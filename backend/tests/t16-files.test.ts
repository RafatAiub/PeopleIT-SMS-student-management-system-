// T16 file storage — integration tests on the real test database. The local
// provider writes to a temp folder; the S3 provider runs with a mocked client
// (presigning is offline maths, nothing leaves the machine).
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';
import request from 'supertest';
import { S3Client } from '@aws-sdk/client-s3';
import { UserRole } from '@prisma/client';

jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import app from '../src/app';
import { env } from '../src/config/env';
import { setStorageForTests } from '../src/modules/files/storage';
import { LocalProvider } from '../src/modules/files/storage/local.provider';
import { S3CompatibleProvider } from '../src/modules/files/storage/s3.provider';
import { runFileCleanup } from '../src/modules/files/files.service';
import { buildKey } from '../src/modules/files/files.logic';
import { cleanupInstitution, createTestInstitution, prisma, type InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180000);

const BASE = '/api/v1/files';
const PDF = Buffer.from('%PDF-1.4\n% test document\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
const auth = (f: InstitutionFixture, role: UserRole) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });

let tmpRoot: string;
let local: LocalProvider;
let a: InstitutionFixture;
let b: InstitutionFixture;
let otherStudentId: string;
const originalMaxMb = env.STORAGE_MAX_FILE_MB;

interface UploadOpts {
  role?: UserRole;
  fx?: InstitutionFixture;
  fileName?: string;
  contentType?: string;
  body?: Buffer;
  purpose?: string;
  entityType?: string;
  entityId?: string;
  category?: string;
}

/** upload-url → PUT content → complete, through the real HTTP API. */
async function upload(o: UploadOpts = {}) {
  const fx = o.fx ?? a;
  const role = o.role ?? UserRole.ADMIN;
  const body = o.body ?? PDF;
  const start = await request(app)
    .post(`${BASE}/upload-url`)
    .set(auth(fx, role))
    .send({
      fileName: o.fileName ?? 'birth certificate.pdf',
      contentType: o.contentType ?? 'application/pdf',
      size: body.length,
      purpose: o.purpose ?? 'student_document',
      // '' = no record attached.
      ...(o.entityType === '' ? {} : { entityType: o.entityType ?? 'student' }),
      ...(o.entityId === '' ? {} : { entityId: o.entityId ?? fx.studentId }),
      ...(o.category ? { category: o.category } : {}),
    });
  if (start.status !== 201) return { start } as const;
  const put = await request(app)
    .put(start.body.data.uploadUrl)
    .set(auth(fx, role))
    .set('Content-Type', start.body.data.headers['Content-Type'])
    .send(body);
  if (put.status !== 204) return { start, put } as const;
  const done = await request(app).post(`${BASE}/${start.body.data.fileId}/complete`).set(auth(fx, role)).send();
  return { start, put, done, id: start.body.data.fileId as string } as const;
}

beforeAll(async () => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 't16-files-'));
  local = new LocalProvider(tmpRoot);
  setStorageForTests(local);
  a = await createTestInstitution('t16a');
  b = await createTestInstitution('t16b');
  const other = await prisma.student.create({
    data: { institutionId: a.institutionId, studentId: `STU-OTHER-${Date.now()}`, firstName: 'Other', lastName: 'Child' },
  });
  otherStudentId = other.id;
});

afterAll(async () => {
  setStorageForTests(null);
  (env as { STORAGE_MAX_FILE_MB: number }).STORAGE_MAX_FILE_MB = originalMaxMb;
  for (const f of [a, b]) {
    if (!f) continue;
    await prisma.institutionFeatureOverride.deleteMany({ where: { institutionId: f.institutionId } });
    await prisma.fileObject.deleteMany({ where: { institutionId: f.institutionId } });
    await cleanupInstitution(f);
  }
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe('T16 local provider end to end', () => {
  it('uploads, completes and opens a private document', async () => {
    const r = await upload({ category: 'birth_certificate' });
    expect(r.start.status).toBe(201);
    expect(r.start.body.data.uploadUrl).toBe(`${BASE}/${r.start.body.data.fileId}/content`);
    expect(r.put!.status).toBe(204);
    expect(r.done!.status).toBe(200);
    expect(r.done!.body.data).toMatchObject({ status: 'READY', visibility: 'PRIVATE', category: 'birth_certificate', size: PDF.length, url: `${BASE}/${r.id}/open` });

    const row = await prisma.fileObject.findUniqueOrThrow({ where: { id: r.id! } });
    expect(row.key.startsWith(`inst/${a.institutionId}/student_document/`)).toBe(true);
    expect(fs.existsSync(local.pathOf(row.key))).toBe(true);

    // JSON mode → short-lived signed /raw link usable without the auth header.
    const signed = await request(app).get(`${BASE}/${r.id}/open`).set(auth(a, UserRole.TEACHER)).set('Accept', 'application/json');
    expect(signed.status).toBe(200);
    expect(signed.body.data.url).toMatch(new RegExp(`^${BASE}/${r.id}/raw\\?exp=\\d+&d=i&sig=`));
    const raw = await request(app).get(signed.body.data.url).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(raw.status).toBe(200);
    expect(raw.headers['content-type']).toMatch(/application\/pdf/);
    expect(raw.headers['content-disposition']).toMatch(/^inline;/);
    expect(raw.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(raw.body as Buffer, PDF)).toBe(0);

    // A tampered signature is a 404.
    const bad = await request(app).get(signed.body.data.url.replace(/sig=.*/, 'sig=AAAA'));
    expect(bad.status).toBe(404);

    // Direct open with the header streams the file; ?download=1 forces attachment.
    const direct = await request(app).get(`${BASE}/${r.id}/open?download=1`).set(auth(a, UserRole.ADMIN));
    expect(direct.status).toBe(200);
    expect(direct.headers['content-disposition']).toMatch(/^attachment;/);
  });

  it('rejects files over the size limit and blocked types', async () => {
    const tooBig = await request(app).post(`${BASE}/upload-url`).set(auth(a, UserRole.ADMIN)).send({
      fileName: 'big.pdf', contentType: 'application/pdf', size: 25 * 1024 * 1024 + 1, purpose: 'general',
    });
    expect(tooBig.status).toBe(413);

    for (const fileName of ['virus.exe', 'page.html', 'icon.svg', 'run.sh']) {
      const res = await request(app).post(`${BASE}/upload-url`).set(auth(a, UserRole.ADMIN)).send({
        fileName, contentType: '', size: 100, purpose: 'general',
      });
      expect(res.status).toBe(415);
    }

    // HTML renamed to .pdf is caught by the magic-byte sniff on complete.
    const disguised = await upload({ purpose: 'general', entityType: '', entityId: '', fileName: 'notes.pdf', body: Buffer.from('<!DOCTYPE html><script>alert(1)</script>') });
    expect(disguised.done!.status).toBe(415);
    expect(await prisma.fileObject.count({ where: { id: disguised.start.body.data.fileId } })).toBe(0);

    // Sending more bytes than the limit is cut off while streaming.
    (env as { STORAGE_MAX_FILE_MB: number }).STORAGE_MAX_FILE_MB = 0.0001; // ~104 bytes
    try {
      const start = await request(app).post(`${BASE}/upload-url`).set(auth(a, UserRole.ADMIN)).send({
        fileName: 'a.txt', contentType: 'text/plain', size: 50, purpose: 'general',
      });
      expect(start.status).toBe(201);
      const put = await request(app).put(start.body.data.uploadUrl).set(auth(a, UserRole.ADMIN)).set('Content-Type', 'text/plain').send(Buffer.alloc(500, 65));
      expect(put.status).toBe(413);
    } finally {
      (env as { STORAGE_MAX_FILE_MB: number }).STORAGE_MAX_FILE_MB = originalMaxMb;
    }
  });

  it('refuses uploads without the feature right', async () => {
    const res = await request(app).post(`${BASE}/upload-url`).set(auth(a, UserRole.GUARDIAN)).send({
      fileName: 'x.pdf', contentType: 'application/pdf', size: 10, purpose: 'student_document', entityType: 'student', entityId: a.studentId,
    });
    expect(res.status).toBe(403);
    const ledger = await request(app).post(`${BASE}/upload-url`).set(auth(a, UserRole.TEACHER)).send({
      fileName: 'bill.pdf', contentType: 'application/pdf', size: 10, purpose: 'ledger_attachment',
    });
    expect(ledger.status).toBe(403);
  });
});

describe('T16 access rules', () => {
  let ownDoc: string;
  let otherDoc: string;
  let medical: string;

  beforeAll(async () => {
    ownDoc = (await upload({ category: 'parent_nid' })).id!;
    otherDoc = (await upload({ entityId: otherStudentId, category: 'photo' })).id!;
    medical = (await upload({ category: 'medical', fileName: 'report.pdf' })).id!;
  });

  it('another school gets 404 for everything', async () => {
    const h = auth(b, UserRole.ADMIN);
    expect((await request(app).get(`${BASE}/${ownDoc}`).set(h)).status).toBe(404);
    expect((await request(app).get(`${BASE}/${ownDoc}/open`).set(h).set('Accept', 'application/json')).status).toBe(404);
    expect((await request(app).patch(`${BASE}/${ownDoc}`).set(h).send({ title: 'x' })).status).toBe(404);
    expect((await request(app).delete(`${BASE}/${ownDoc}`).set(h)).status).toBe(404);
    const list = await request(app).get(BASE).query({ entityType: 'student', entityId: a.studentId }).set(h);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(0);
  });

  it("a guardian opens their own child's document but not another child's", async () => {
    const g = auth(a, UserRole.GUARDIAN);
    expect((await request(app).get(`${BASE}/${ownDoc}/open`).set(g).set('Accept', 'application/json')).status).toBe(200);
    expect((await request(app).get(`${BASE}/${otherDoc}/open`).set(g).set('Accept', 'application/json')).status).toBe(404);
    const mine = await request(app).get(BASE).query({ entityType: 'student', entityId: a.studentId }).set(g);
    expect(mine.status).toBe(200);
    expect(mine.body.data.map((f: { id: string }) => f.id)).toEqual(expect.arrayContaining([ownDoc, medical]));
    expect(mine.body.data.every((f: { canManage: boolean }) => f.canManage === false)).toBe(true);
    const others = await request(app).get(BASE).query({ entityType: 'student', entityId: otherStudentId }).set(g);
    expect(others.body.data).toHaveLength(0);
    // Purpose-wide listing is staff only.
    expect((await request(app).get(BASE).set(g)).status).toBe(403);
    // Guardians cannot delete documents.
    expect((await request(app).delete(`${BASE}/${ownDoc}`).set(g)).status).toBe(403);
  });

  it('medical documents: editors and guardians only', async () => {
    const open = (role: UserRole) => request(app).get(`${BASE}/${medical}/open`).set(auth(a, role)).set('Accept', 'application/json');
    expect((await open(UserRole.TEACHER)).status).toBe(200); // default grid: students edit
    expect((await open(UserRole.ACCOUNTANT)).status).toBe(404); // students view only
    expect((await open(UserRole.GUARDIAN)).status).toBe(200);
    expect((await open(UserRole.STUDENT)).status).toBe(404);
    expect((await open(UserRole.ADMIN)).status).toBe(200);
    // The student still sees their non-medical documents.
    expect((await request(app).get(`${BASE}/${ownDoc}/open`).set(auth(a, UserRole.STUDENT)).set('Accept', 'application/json')).status).toBe(200);
  });

  it('PUBLIC files open without login; PRIVATE ones do not', async () => {
    const pub = await upload({ purpose: 'website_media', entityType: '', entityId: '', fileName: 'banner.png', contentType: 'image/png', body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]) });
    expect(pub.done!.body.data.visibility).toBe('PUBLIC');
    const anon = await request(app).get(`${BASE}/${pub.id}/open`);
    expect(anon.status).toBe(200);
    expect(anon.headers['content-type']).toMatch(/image\/png/);
    expect(anon.headers['cache-control']).toMatch(/public/);
    expect((await request(app).get(`${BASE}/${ownDoc}/open`)).status).toBe(404);
  });

  it('rename, recategorise, soft delete and restore', async () => {
    const h = auth(a, UserRole.TEACHER);
    const ren = await request(app).patch(`${BASE}/${ownDoc}`).set(h).send({ title: 'Father NID', category: 'admission_form', description: 'front side' });
    expect(ren.status).toBe(200);
    expect(ren.body.data).toMatchObject({ title: 'Father NID', category: 'admission_form', description: 'front side' });
    expect((await request(app).patch(`${BASE}/${ownDoc}`).set(h).send({ category: 'cv' })).status).toBe(400);

    expect((await request(app).delete(`${BASE}/${ownDoc}`).set(h)).status).toBe(204);
    const list = await request(app).get(BASE).query({ entityType: 'student', entityId: a.studentId }).set(h);
    expect(list.body.data.map((f: { id: string }) => f.id)).not.toContain(ownDoc);
    const trash = await request(app).get(BASE).query({ entityType: 'student', entityId: a.studentId, deleted: '1' }).set(h);
    expect(trash.body.data.map((f: { id: string }) => f.id)).toContain(ownDoc);
    expect((await request(app).get(`${BASE}/${ownDoc}/open`).set(h).set('Accept', 'application/json')).status).toBe(404);

    const back = await request(app).post(`${BASE}/${ownDoc}/restore`).set(h).send();
    expect(back.status).toBe(200);
    expect(back.body.data.status).toBe('READY');
  });

  it('reports usage and refuses uploads over the storage quota', async () => {
    const usage = await request(app).get(`${BASE}/usage`).set(auth(a, UserRole.ADMIN));
    expect(usage.status).toBe(200);
    expect(usage.body.data.usedBytes).toBeGreaterThan(0);
    expect(usage.body.data.limitBytes).toBeNull();

    await prisma.featureFlag.upsert({ where: { key: 'limit.storage_mb' }, create: { key: 'limit.storage_mb', defaultEnabled: true }, update: {} });
    await prisma.institutionFeatureOverride.create({ data: { institutionId: a.institutionId, featureKey: 'limit.storage_mb', enabled: true, limitValue: 1 } });
    const refused = await request(app).post(`${BASE}/upload-url`).set(auth(a, UserRole.ADMIN)).send({
      fileName: 'big.pdf', contentType: 'application/pdf', size: 2 * 1024 * 1024, purpose: 'general',
    });
    expect(refused.status).toBe(422);
    expect(refused.body.message).toBe('Storage limit reached');
    const after = await request(app).get(`${BASE}/usage`).set(auth(a, UserRole.ADMIN));
    expect(after.body.data.limitBytes).toBe(1024 * 1024);
    await prisma.institutionFeatureOverride.deleteMany({ where: { institutionId: a.institutionId } });
  });
});

describe('T16 cleanup job', () => {
  it('removes stale PENDING uploads and files deleted over 30 days ago', async () => {
    const day = 24 * 3600 * 1000;
    const mk = async (status: 'PENDING' | 'DELETED' | 'READY', createdAgo: number, deletedAgo?: number) => {
      const id = `fclean${Math.random().toString(36).slice(2, 12)}`;
      const key = buildKey(a.institutionId, 'general', id, 'x.txt');
      await local.put(key, Buffer.from('hello'), { contentType: 'text/plain' });
      await prisma.fileObject.create({
        data: {
          id, institutionId: a.institutionId, key, originalName: 'x.txt', contentType: 'text/plain', size: 5, purpose: 'general', status,
          createdAt: new Date(Date.now() - createdAgo), deletedAt: deletedAgo ? new Date(Date.now() - deletedAgo) : null,
        },
      });
      return { id, key };
    };
    const stalePending = await mk('PENDING', 25 * 3600 * 1000);
    const freshPending = await mk('PENDING', 3600 * 1000);
    const oldDeleted = await mk('DELETED', 40 * day, 31 * day);
    const recentDeleted = await mk('DELETED', 40 * day, 5 * day);

    const out = await runFileCleanup();
    expect(out.pending).toBeGreaterThanOrEqual(1);
    expect(out.purged).toBeGreaterThanOrEqual(1);
    for (const gone of [stalePending, oldDeleted]) {
      expect(await prisma.fileObject.count({ where: { id: gone.id } })).toBe(0);
      expect(fs.existsSync(local.pathOf(gone.key))).toBe(false);
    }
    for (const kept of [freshPending, recentDeleted]) {
      expect(await prisma.fileObject.count({ where: { id: kept.id } })).toBe(1);
      expect(fs.existsSync(local.pathOf(kept.key))).toBe(true);
    }
  });
});

describe('T16 S3-compatible provider (mocked client)', () => {
  const objects = new Map<string, { body: Buffer; type: string }>();
  let client: S3Client;

  beforeAll(() => {
    client = new S3Client({
      region: 'auto',
      endpoint: 'https://acct.r2.cloudflarestorage.com',
      credentials: { accessKeyId: 'test-key', secretAccessKey: 'test-secret' },
    });
    jest.spyOn(client, 'send').mockImplementation((async (cmd: { constructor: { name: string }; input: Record<string, unknown> }) => {
      const key = String(cmd.input.Key);
      const name = cmd.constructor.name;
      if (name === 'HeadObjectCommand') {
        const o = objects.get(key);
        if (!o) throw Object.assign(new Error('NotFound'), { name: 'NotFound', $metadata: { httpStatusCode: 404 } });
        return { ContentLength: o.body.length, ContentType: o.type };
      }
      if (name === 'GetObjectCommand') {
        const o = objects.get(key);
        if (!o) throw Object.assign(new Error('NoSuchKey'), { name: 'NoSuchKey' });
        const range = /bytes=(\d+)-(\d+)/.exec(String(cmd.input.Range || ''));
        const body = range ? o.body.subarray(Number(range[1]), Number(range[2]) + 1) : o.body;
        return { Body: Readable.from([body]), ContentLength: body.length, ContentType: o.type };
      }
      if (name === 'PutObjectCommand') {
        objects.set(key, { body: cmd.input.Body as Buffer, type: String(cmd.input.ContentType) });
        return {};
      }
      if (name === 'DeleteObjectCommand') {
        objects.delete(key);
        return {};
      }
      throw new Error(`unexpected ${name}`);
    }) as never);
    setStorageForTests(
      new S3CompatibleProvider(
        { bucket: 'peoplenit-files', region: 'auto', endpoint: 'https://acct.r2.cloudflarestorage.com', accessKeyId: 'test-key', secretAccessKey: 'test-secret' },
        client,
      ),
    );
  });

  afterAll(() => setStorageForTests(local));

  it('presigns a size-locked PUT, completes after HEAD and serves a presigned GET', async () => {
    const start = await request(app).post(`${BASE}/upload-url`).set(auth(a, UserRole.ADMIN)).send({
      fileName: 'tc.pdf', contentType: 'application/pdf', size: PDF.length, purpose: 'student_document', entityType: 'student', entityId: a.studentId, category: 'transfer_certificate',
    });
    expect(start.status).toBe(201);
    const url = new URL(start.body.data.uploadUrl);
    expect(url.host).toBe('peoplenit-files.acct.r2.cloudflarestorage.com');
    expect(url.pathname).toMatch(new RegExp(`^/inst/${a.institutionId}/student_document/`));
    expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toMatch(/content-length/);
    expect(Number(url.searchParams.get('X-Amz-Expires'))).toBe(600);
    expect(start.body.data.headers).toEqual({ 'Content-Type': 'application/pdf' });

    // Local content endpoint does not exist for S3.
    expect((await request(app).put(`${BASE}/${start.body.data.fileId}/content`).set(auth(a, UserRole.ADMIN)).send(PDF)).status).toBe(404);

    // Complete before the browser PUT → refused; after → READY.
    expect((await request(app).post(`${BASE}/${start.body.data.fileId}/complete`).set(auth(a, UserRole.ADMIN))).status).toBe(400);
    objects.set(decodeURIComponent(url.pathname.slice(1)), { body: PDF, type: 'application/pdf' });
    const done = await request(app).post(`${BASE}/${start.body.data.fileId}/complete`).set(auth(a, UserRole.ADMIN));
    expect(done.status).toBe(200);
    expect(done.body.data.status).toBe('READY');

    const open = await request(app).get(`${BASE}/${start.body.data.fileId}/open`).set(auth(a, UserRole.GUARDIAN)).set('Accept', 'application/json');
    expect(open.status).toBe(200);
    const get = new URL(open.body.data.url);
    expect(get.host).toBe('peoplenit-files.acct.r2.cloudflarestorage.com');
    expect(get.searchParams.get('response-content-disposition')).toMatch(/^inline; filename="tc.pdf"/);
    expect(Number(get.searchParams.get('X-Amz-Expires'))).toBe(300);

    const redirect = await request(app).get(`${BASE}/${start.body.data.fileId}/open`).set(auth(a, UserRole.ADMIN));
    expect(redirect.status).toBe(302);
    expect(redirect.headers.location).toMatch(/^https:\/\/peoplenit-files\.acct\.r2\.cloudflarestorage\.com\//);

    // Cross-school is still 404 with S3.
    expect((await request(app).get(`${BASE}/${start.body.data.fileId}/open`).set(auth(b, UserRole.ADMIN)).set('Accept', 'application/json')).status).toBe(404);
  });
});
