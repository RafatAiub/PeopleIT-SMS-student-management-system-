// P3 — print designs over HTTP: roles, one default per type, preview, real PDFs, bulk, export, tenant isolation.
jest.mock('../src/modules/notifications/notifications.service', () => ({
  __esModule: true,
  notifySafe: jest.fn(),
  notify: jest.fn(),
  buildDedupeKey: (...p: string[]) => p.join(':'),
}));

import request from 'supertest';
import ExcelJS from 'exceljs';
import { Prisma, UserRole } from '@prisma/client';
import app from '../src/app';
import { disconnectFixtures, prisma } from './helpers/fixtures';
import { makeInvoice, makeStudent, p2Cleanup, p2Setup, type P2Fixture } from './helpers/p2-fees-fixtures';

jest.setTimeout(180000);

// supertest: collect binary bodies as a Buffer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const binary = (res: any, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};
const pageCount = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

describe('P3 print routes', () => {
  let p: P2Fixture;
  let other: P2Fixture;
  const tok = (f: P2Fixture, r: UserRole) => `Bearer ${f.fx.usersByRole[r].token}`;
  let invoiceId: string;
  let paymentId: string;

  beforeAll(async () => {
    p = await p2Setup(`p3-routes-${Date.now()}`);
    other = await p2Setup(`p3-routes-b-${Date.now()}`);
    await prisma.institution.update({ where: { id: p.fx.institutionId }, data: { nameBn: 'পরীক্ষা শিক্ষা প্রতিষ্ঠান', eiin: '999111' } });
    const inv = await makeInvoice(p, p.fx.studentId, 1200, { dueDate: new Date(Date.now() + 86400000) });
    invoiceId = inv.id;
    const pay = await prisma.payment.create({
      data: { invoiceId, amount: new Prisma.Decimal(500), method: 'BKASH_PERSONAL', recordedBy: p.fx.usersByRole[UserRole.ACCOUNTANT].userId, receiptNo: `RCP-P3-${Date.now()}` },
    });
    await prisma.invoice.update({ where: { id: invoiceId }, data: { paidAmount: new Prisma.Decimal(500), dueAmount: new Prisma.Decimal(700), status: 'PARTIAL' } });
    paymentId = pay.id;
    const s2 = await makeStudent(p);
    await makeInvoice(p, s2.id, 800);
    await makeInvoice(p, s2.id, 300);
  }, 120000);

  afterAll(async () => {
    await p2Cleanup(p);
    await p2Cleanup(other);
    await disconnectFixtures();
  }, 120000);

  it('designs: ADMIN writes, ACCOUNTANT reads, only one default per type', async () => {
    const list = await request(app).get('/api/v1/print-templates?docType=RECEIPT').set('Authorization', tok(p, UserRole.ACCOUNTANT));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ builtIn: true, isDefault: true });

    const denied = await request(app).post('/api/v1/print-templates').set('Authorization', tok(p, UserRole.ACCOUNTANT)).send({ docType: 'RECEIPT', name: 'X' });
    expect(denied.status).toBe(403);
    expect((await request(app).get('/api/v1/print-templates').set('Authorization', tok(p, UserRole.GUARDIAN))).status).toBe(403);

    const bad = await request(app).post('/api/v1/print-templates').set('Authorization', tok(p, UserRole.ADMIN)).send({ docType: 'RECEIPT', name: 'Bad', settings: { accentColor: 'blue' } });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.status).toBeLessThan(500);

    const a = await request(app).post('/api/v1/print-templates').set('Authorization', tok(p, UserRole.ADMIN))
      .send({ docType: 'RECEIPT', name: 'Bangla 2-copy', isDefault: true, settings: { language: 'bn', banglaDigits: true, paper: 'A4_2COPY' } });
    expect(a.status).toBe(201);
    const b = await request(app).post('/api/v1/print-templates').set('Authorization', tok(p, UserRole.ADMIN))
      .send({ docType: 'RECEIPT', name: 'Thermal', isDefault: true, settings: { paper: 'THERMAL_80' } });
    expect(b.status).toBe(201);
    const defaults = await prisma.printTemplate.count({ where: { institutionId: p.fx.institutionId, docType: 'RECEIPT', isDefault: true } });
    expect(defaults).toBe(1);

    const back = await request(app).post(`/api/v1/print-templates/${a.body.data.id}/default`).set('Authorization', tok(p, UserRole.ADMIN));
    expect(back.status).toBe(200);
    const rows = await prisma.printTemplate.findMany({ where: { institutionId: p.fx.institutionId, docType: 'RECEIPT' } });
    expect(rows.filter((r) => r.isDefault).map((r) => r.id)).toEqual([a.body.data.id]);

    const reset = await request(app).post(`/api/v1/print-templates/${b.body.data.id}/reset`).set('Authorization', tok(p, UserRole.ADMIN));
    expect(reset.body.data.settings.paper).toBe('A5');

    // Another school cannot see or edit these designs.
    expect((await request(app).put(`/api/v1/print-templates/${a.body.data.id}`).set('Authorization', tok(other, UserRole.ADMIN)).send({ name: 'Mine' })).status).toBe(404);
  });

  it('preview: model JSON from the school\'s latest data, or a PDF', async () => {
    const m = await request(app).post('/api/v1/print-templates/preview').set('Authorization', tok(p, UserRole.ADMIN))
      .send({ docType: 'RECEIPT', settings: { language: 'bn' } });
    expect(m.status).toBe(200);
    expect(m.body.data.sample).toBe(false);
    expect(m.body.data.model.title).toBe('টাকা প্রাপ্তির রসিদ');
    expect(m.body.data.model.header.name).toBe('পরীক্ষা শিক্ষা প্রতিষ্ঠান');
    expect(JSON.stringify(m.body.data.model.totals)).toContain('বিকাশ'); // BKASH_PERSONAL → human label

    const sample = await request(app).post('/api/v1/print-templates/preview').set('Authorization', tok(other, UserRole.ADMIN)).send({ docType: 'INVOICE' });
    expect(sample.body.data.sample).toBe(true);

    const pdf = await request(app).post('/api/v1/print-templates/preview').set('Authorization', tok(p, UserRole.ADMIN))
      .send({ docType: 'INVOICE', format: 'pdf' }).buffer(true).parse(binary);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('invoice and receipt PDFs: guardian gets own child only; fee receipt URL uses the default design', async () => {
    const g = await request(app).get(`/api/v1/print-templates/invoices/${invoiceId}/pdf`).set('Authorization', tok(p, UserRole.GUARDIAN)).buffer(true).parse(binary);
    expect(g.status).toBe(200);
    expect(/HindSiliguri/.test((g.body as Buffer).toString('latin1'))).toBe(true);
    expect((await request(app).get(`/api/v1/print-templates/invoices/${invoiceId}/pdf`).set('Authorization', tok(other, UserRole.GUARDIAN))).status).toBe(404);
    expect((await request(app).get(`/api/v1/print-templates/invoices/${invoiceId}/pdf`).set('Authorization', tok(other, UserRole.ADMIN))).status).toBe(404);
    // Only staff may pick a design.
    expect((await request(app).get(`/api/v1/print-templates/invoices/${invoiceId}/pdf?templateId=abc`).set('Authorization', tok(p, UserRole.GUARDIAN))).status).toBe(403);

    const r = await request(app).get(`/api/v1/fees/payments/${paymentId}/receipt/pdf`).set('Authorization', tok(p, UserRole.ACCOUNTANT)).buffer(true).parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(pageCount(r.body as Buffer)).toBe(1); // default = Bangla 2-copy (both copies on one page)
    expect((await request(app).get(`/api/v1/fees/payments/${paymentId}/receipt/pdf`).set('Authorization', tok(other, UserRole.ACCOUNTANT))).status).toBe(404);
    expect((await request(app).get(`/api/v1/print-templates/receipts/${paymentId}/pdf`).set('Authorization', tok(p, UserRole.STUDENT))).status).toBe(200);
  });

  it('bulk PDF (2 per page) and Excel/CSV export, staff only', async () => {
    const one = await request(app).post('/api/v1/print-templates/invoices/bulk-pdf').set('Authorization', tok(p, UserRole.ACCOUNTANT)).send({}).buffer(true).parse(binary);
    expect(one.status).toBe(200);
    expect(one.headers['x-document-count']).toBe('3');
    expect(pageCount(one.body as Buffer)).toBe(3);
    const two = await request(app).post('/api/v1/print-templates/invoices/bulk-pdf').set('Authorization', tok(p, UserRole.ACCOUNTANT)).send({ perPage: 2 }).buffer(true).parse(binary);
    expect(pageCount(two.body as Buffer)).toBe(2);
    const partial = await request(app).post('/api/v1/print-templates/invoices/bulk-pdf').set('Authorization', tok(p, UserRole.ACCOUNTANT)).send({ status: 'PARTIAL' }).buffer(true).parse(binary);
    expect(partial.headers['x-document-count']).toBe('1');
    expect((await request(app).post('/api/v1/print-templates/invoices/bulk-pdf').set('Authorization', tok(p, UserRole.GUARDIAN)).send({})).status).toBe(403);
    expect((await request(app).post('/api/v1/print-templates/invoices/bulk-pdf').set('Authorization', tok(other, UserRole.ADMIN)).send({ invoiceIds: [invoiceId] })).status).toBe(404);

    const csv = await request(app).get('/api/v1/print-templates/invoices/export?format=csv&status=PARTIAL').set('Authorization', tok(p, UserRole.ACCOUNTANT));
    expect(csv.status).toBe(200);
    const text = csv.text.charCodeAt(0) === 0xfeff ? csv.text.slice(1) : csv.text; // strip the BOM
    const lines = text.trim().split('\r\n');
    expect(lines[0].startsWith('Invoice No,Student,Student ID,Class')).toBe(true);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('1200.00,500.00,700.00');

    const xlsx = await request(app).get('/api/v1/print-templates/invoices/export?format=xlsx').set('Authorization', tok(p, UserRole.ADMIN)).buffer(true).parse(binary);
    expect(xlsx.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(xlsx.body as any);
    const ws = wb.worksheets[0];
    expect(ws.getRow(1).getCell(1).value).toBe('Invoice No');
    expect(ws.rowCount).toBe(1 + 3 + 1); // header + 3 invoices + total
    expect((await request(app).get('/api/v1/print-templates/invoices/export').set('Authorization', tok(p, UserRole.STUDENT))).status).toBe(403);
  });
});
