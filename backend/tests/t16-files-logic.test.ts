// T16 file storage — pure rules (no database).
import {
  buildKey,
  canManage,
  canOpenPrivate,
  canUpload,
  categoriesFor,
  checkFile,
  dispositionFor,
  fileExtension,
  keyBelongsTo,
  limitBytesFromMb,
  looksDangerous,
  MB,
  PURPOSE_RULES,
  signRawToken,
  slugifyName,
  verifyRawToken,
  wouldExceedQuota,
  type Actor,
  type FileFacts,
} from '../src/modules/files/files.logic';
import { storageEnvIssues, storageEnvWarnings } from '../src/config/envChecks';
import { isOwnFileUrl } from '../src/utils/url';
import { assertSafeKey } from '../src/modules/files/storage/storage.types';
import { contentDisposition } from '../src/modules/files/storage/s3.provider';

const MAX = 25 * MB;
const actor = (role: string, rights: Record<string, string[]> = {}, governed = false, userId = 'u1'): Actor => ({ userId, role, governed, rights });
const noRel = { isStudentSelf: false, isGuardianOfStudent: false };

describe('T16 checkFile — type and size', () => {
  it('accepts allowed extension + matching or generic MIME and returns the canonical type', () => {
    expect(checkFile({ fileName: 'a.PDF', contentType: 'application/pdf', size: 10 }, MAX)).toMatchObject({ ok: true, ext: 'pdf', contentType: 'application/pdf' });
    expect(checkFile({ fileName: 'b.docx', contentType: '', size: 10 }, MAX)).toMatchObject({ ok: true });
    expect(checkFile({ fileName: 'c.csv', contentType: 'application/vnd.ms-excel', size: 10 }, MAX)).toMatchObject({ ok: true, contentType: 'text/csv' });
    expect(checkFile({ fileName: 'd.jpg', contentType: 'application/octet-stream', size: 10 }, MAX)).toMatchObject({ ok: true, contentType: 'image/jpeg' });
  });

  it('blocks executables, scripts, html, svg and xml', () => {
    for (const n of ['x.exe', 'x.msi', 'x.bat', 'x.sh', 'x.ps1', 'x.js', 'x.html', 'x.htm', 'x.svg', 'x.xml', 'x.apk', 'report.pdf.exe', 'noext']) {
      expect(checkFile({ fileName: n, contentType: '', size: 10 }, MAX)).toMatchObject({ ok: false, code: 'type_not_allowed', status: 415 });
    }
  });

  it('refuses a MIME that does not match the extension or is dangerous', () => {
    expect(checkFile({ fileName: 'a.png', contentType: 'text/html', size: 10 }, MAX)).toMatchObject({ ok: false, status: 415 });
    expect(checkFile({ fileName: 'a.jpg', contentType: 'image/svg+xml', size: 10 }, MAX)).toMatchObject({ ok: false });
    expect(checkFile({ fileName: 'a.pdf', contentType: 'image/png', size: 10 }, MAX)).toMatchObject({ ok: false });
  });

  it('enforces the 25 MB limit and refuses empty files', () => {
    expect(checkFile({ fileName: 'a.pdf', contentType: 'application/pdf', size: MAX }, MAX)).toMatchObject({ ok: true });
    expect(checkFile({ fileName: 'a.pdf', contentType: 'application/pdf', size: MAX + 1 }, MAX)).toMatchObject({ ok: false, code: 'too_large', status: 413 });
    expect(checkFile({ fileName: 'a.pdf', contentType: 'application/pdf', size: 0 }, MAX)).toMatchObject({ ok: false, code: 'empty' });
  });

  it('sniffs executables and markup by magic bytes', () => {
    expect(looksDangerous(Buffer.from('MZ\x90\x00'))).toBe(true);
    expect(looksDangerous(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))).toBe(true);
    expect(looksDangerous(Buffer.from('  <!DOCTYPE html><html>'))).toBe(true);
    expect(looksDangerous(Buffer.from('<svg xmlns="..."'))).toBe(true);
    expect(looksDangerous(Buffer.from('#!/bin/sh'))).toBe(true);
    expect(looksDangerous(Buffer.from('%PDF-1.7'))).toBe(false);
    expect(looksDangerous(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(looksDangerous(Buffer.from('name,class\nRahim,5'))).toBe(false);
  });

  it('previews images/pdf/audio/video inline and downloads everything else', () => {
    expect(dispositionFor('image/png', false)).toBe('inline');
    expect(dispositionFor('application/pdf', false)).toBe('inline');
    expect(dispositionFor('application/zip', false)).toBe('attachment');
    expect(dispositionFor('image/png', true)).toBe('attachment');
    expect(contentDisposition('attachment', 'জন্ম সনদ.pdf')).toMatch(/^attachment; filename="_+ _+\.pdf"; filename\*=UTF-8''/);
  });
});

describe('T16 keys', () => {
  it('builds tenant-prefixed, slugged keys', () => {
    const key = buildKey('inst1', 'student_document', 'fabc', 'Birth Certificate (scan).PDF', new Date(Date.UTC(2026, 11, 10)));
    expect(key).toBe('inst/inst1/student_document/2026/12/fabc-birth-certificate-scan.pdf');
    expect(keyBelongsTo(key, 'inst1')).toBe(true);
    expect(keyBelongsTo(key, 'inst2')).toBe(false);
    expect(slugifyName('জন্ম.pdf')).toBe('file');
    expect(fileExtension('a.b.TXT')).toBe('txt');
    expect(() => buildKey('../x', 'general', 'id', 'a.pdf')).toThrow();
  });

  it('refuses traversal keys', () => {
    for (const k of ['../etc/passwd', 'inst/a/../../b', '/inst/a', 'inst\\a', 'other/a']) expect(() => assertSafeKey(k)).toThrow();
    expect(() => assertSafeKey('inst/a/general/2026/01/x.pdf')).not.toThrow();
  });

  it('recognises own file URLs', () => {
    expect(isOwnFileUrl('/api/v1/files/fabc123/open')).toBe(true);
    expect(isOwnFileUrl('https://api.example.com/api/v1/files/fabc123/open')).toBe(true);
    expect(isOwnFileUrl('/api/v1/files/../open')).toBe(false);
    expect(isOwnFileUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('T16 purposes and permissions', () => {
  it('maps purposes to default visibility', () => {
    expect(PURPOSE_RULES.website_media.visibility).toBe('PUBLIC');
    expect(PURPOSE_RULES.logo.visibility).toBe('PUBLIC');
    expect(PURPOSE_RULES.event.visibility).toBe('PUBLIC');
    expect(PURPOSE_RULES.student_document.visibility).toBe('PRIVATE');
    expect(PURPOSE_RULES.ledger_attachment.visibility).toBe('PRIVATE');
  });

  it('upload rights follow the feature rights', () => {
    expect(canUpload('student_document', actor('ADMIN'))).toBe(true);
    expect(canUpload('student_document', actor('TEACHER', { students: ['view', 'edit'] }, true))).toBe(true);
    expect(canUpload('student_document', actor('TEACHER', { students: ['view'] }, true))).toBe(false);
    expect(canUpload('student_document', actor('GUARDIAN'))).toBe(false);
    expect(canUpload('staff_document', actor('TEACHER', {}, true))).toBe(false);
    expect(canUpload('website_media', actor('TEACHER', { website: ['create'] }, true))).toBe(true);
    expect(canUpload('ledger_attachment', actor('ACCOUNTANT', {}, true))).toBe(true);
    expect(canUpload('ledger_attachment', actor('TEACHER', {}, true))).toBe(false);
    expect(canUpload('avatar', actor('STUDENT'))).toBe(true);
    expect(canUpload('logo', actor('TEACHER', {}, true))).toBe(false);
  });

  const studentDoc = (extra: Partial<FileFacts> = {}): FileFacts => ({
    institutionId: 'i1', purpose: 'student_document', visibility: 'PRIVATE', uploadedById: 'staff1', entityType: 'student', entityId: 's1', category: 'birth_certificate', ...extra,
  });

  it('student documents: staff with students view, the student and their guardians', () => {
    expect(canOpenPrivate(studentDoc(), actor('TEACHER', { students: ['view'] }, true), noRel)).toBe(true);
    expect(canOpenPrivate(studentDoc(), actor('TRANSPORT_OFFICER', {}, true), noRel)).toBe(false);
    expect(canOpenPrivate(studentDoc(), actor('GUARDIAN'), { isStudentSelf: false, isGuardianOfStudent: true })).toBe(true);
    expect(canOpenPrivate(studentDoc(), actor('GUARDIAN'), noRel)).toBe(false);
    expect(canOpenPrivate(studentDoc(), actor('STUDENT'), { isStudentSelf: true, isGuardianOfStudent: false })).toBe(true);
  });

  it('medical documents: only record editors and guardians', () => {
    const med = studentDoc({ category: 'medical' });
    expect(canOpenPrivate(med, actor('TEACHER', { students: ['view'] }, true), noRel)).toBe(false);
    expect(canOpenPrivate(med, actor('TEACHER', { students: ['view', 'edit'] }, true), noRel)).toBe(true);
    expect(canOpenPrivate(med, actor('GUARDIAN'), { isStudentSelf: false, isGuardianOfStudent: true })).toBe(true);
    expect(canOpenPrivate(med, actor('STUDENT'), { isStudentSelf: true, isGuardianOfStudent: false })).toBe(false);
    expect(canOpenPrivate(med, actor('ADMIN'), noRel)).toBe(true);
  });

  it('staff documents: staff view right or the staff member', () => {
    const doc: FileFacts = { ...studentDoc(), purpose: 'staff_document', entityType: 'staff', entityId: 't1', category: 'cv' };
    expect(canOpenPrivate(doc, actor('TEACHER', {}, true, 't1'), noRel)).toBe(true);
    expect(canOpenPrivate(doc, actor('TEACHER', {}, true, 't2'), noRel)).toBe(false);
    expect(canOpenPrivate(doc, actor('ACCOUNTANT', { staff: ['view'] }, true), noRel)).toBe(true);
    expect(canManage(doc, actor('TEACHER', {}, true, 't1'))).toBe(false);
    expect(canManage(doc, actor('ADMIN'))).toBe(true);
  });

  it('tenant-wide purposes open for any member; the uploader always can', () => {
    const lecture: FileFacts = { ...studentDoc(), purpose: 'lecture', entityType: null, entityId: null, category: null };
    expect(canOpenPrivate(lecture, actor('STUDENT'), noRel)).toBe(true);
    const ledger: FileFacts = { ...lecture, purpose: 'ledger_attachment', uploadedById: 'acc1' };
    expect(canOpenPrivate(ledger, actor('TEACHER', {}, true), noRel)).toBe(false);
    expect(canOpenPrivate(ledger, actor('ACCOUNTANT', {}, true, 'acc1'), noRel)).toBe(true);
  });

  it('category lists per record type', () => {
    expect(categoriesFor('student')).toContain('birth_certificate');
    expect(categoriesFor('student')).not.toContain('cv');
    expect(categoriesFor('staff')).toContain('appointment_letter');
  });
});

describe('T16 signed links, quota and env checks', () => {
  it('signs and verifies local raw links', () => {
    const exp = Math.floor(Date.now() / 1000) + 60;
    const sig = signRawToken('secret', 'f1', exp, 'inline');
    expect(verifyRawToken('secret', 'f1', exp, 'inline', sig)).toBe(true);
    expect(verifyRawToken('secret', 'f2', exp, 'inline', sig)).toBe(false);
    expect(verifyRawToken('secret', 'f1', exp, 'attachment', sig)).toBe(false);
    expect(verifyRawToken('other', 'f1', exp, 'inline', sig)).toBe(false);
    expect(verifyRawToken('secret', 'f1', exp - 120, 'inline', signRawToken('secret', 'f1', exp - 120, 'inline'))).toBe(false);
  });

  it('quota math', () => {
    expect(limitBytesFromMb(null)).toBeNull();
    expect(limitBytesFromMb(10)).toBe(10 * MB);
    expect(wouldExceedQuota(9 * MB, MB, 10 * MB)).toBe(false);
    expect(wouldExceedQuota(9 * MB, MB + 1, 10 * MB)).toBe(true);
    expect(wouldExceedQuota(1e12, 1, null)).toBe(false);
  });

  it('s3 needs bucket, keys and endpoint; local in production only warns', () => {
    expect(storageEnvIssues({ STORAGE_PROVIDER: 'local' })).toEqual([]);
    const keys = storageEnvIssues({ STORAGE_PROVIDER: 's3' }).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_ENDPOINT']));
    expect(storageEnvIssues({ STORAGE_PROVIDER: 's3', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's', S3_ENDPOINT: 'https://x.r2.cloudflarestorage.com' })).toEqual([]);
    // Old AWS_* names still work.
    expect(storageEnvIssues({ STORAGE_PROVIDER: 's3', AWS_S3_BUCKET: 'b', AWS_ACCESS_KEY_ID: 'k', AWS_SECRET_ACCESS_KEY: 's', AWS_REGION: 'ap-southeast-1' })).toEqual([]);
    expect(storageEnvIssues({ STORAGE_PROVIDER: 's3', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's', S3_ENDPOINT: 'ftp://x' }).map((i) => i.key)).toEqual(['S3_ENDPOINT']);
    expect(storageEnvWarnings({ NODE_ENV: 'production', STORAGE_PROVIDER: 'local' })).toHaveLength(1);
    expect(storageEnvWarnings({ NODE_ENV: 'development', STORAGE_PROVIDER: 'local' })).toHaveLength(0);
  });
});
