import ExcelJS from 'exceljs';
import { prisma } from '../../config/prisma';
import { BadRequestError } from '../../utils/AppError';
import { buildInvoiceWhere, EXPORT_LIMIT, type InvoiceFilters } from './printData.service';

// =============================================================================
// P3: invoice list export (.xlsx / .csv) with the same filters as bulk print.
// =============================================================================

export const INVOICE_EXPORT_COLUMNS = [
  { key: 'invoiceNo', label: 'Invoice No', width: 22 },
  { key: 'studentName', label: 'Student', width: 26 },
  { key: 'studentId', label: 'Student ID', width: 14 },
  { key: 'className', label: 'Class', width: 12 },
  { key: 'sectionName', label: 'Section', width: 10 },
  { key: 'roll', label: 'Roll', width: 8 },
  { key: 'month', label: 'Month', width: 10 },
  { key: 'issueDate', label: 'Issue date', width: 12 },
  { key: 'dueDate', label: 'Due date', width: 12 },
  { key: 'status', label: 'Status', width: 11 },
  { key: 'total', label: 'Total', width: 12, money: true },
  { key: 'paid', label: 'Paid', width: 12, money: true },
  { key: 'due', label: 'Due', width: 12, money: true },
] as const;

export type ExportRow = Record<(typeof INVOICE_EXPORT_COLUMNS)[number]['key'], string | number>;
export type InvoiceExportFormat = 'xlsx' | 'csv';

const dhakaDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d);

export async function loadExportRows(tenantId: string, filters: InvoiceFilters): Promise<ExportRow[]> {
  const where = buildInvoiceWhere(tenantId, filters);
  const count = await prisma.invoice.count({ where });
  if (count > EXPORT_LIMIT) throw new BadRequestError(`Too many invoices (${count}). Export at most ${EXPORT_LIMIT} at a time — narrow the filters.`);
  const rows = await prisma.invoice.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: {
      invoiceNo: true,
      createdAt: true,
      dueDate: true,
      status: true,
      totalAmount: true,
      paidAmount: true,
      dueAmount: true,
      feePeriod: { select: { period: true } },
      student: { select: { firstName: true, lastName: true, studentId: true, rollNumber: true, class: { select: { name: true } }, section: { select: { name: true } } } },
    },
  });
  return rows.map((r) => ({
    invoiceNo: r.invoiceNo,
    studentName: r.student ? `${r.student.firstName} ${r.student.lastName}`.trim() : '',
    studentId: r.student?.studentId ?? '',
    className: r.student?.class?.name ?? '',
    sectionName: r.student?.section?.name ?? '',
    roll: r.student?.rollNumber ?? '',
    month: r.feePeriod?.period ?? '',
    issueDate: dhakaDate(r.createdAt),
    dueDate: dhakaDate(r.dueDate),
    status: r.status,
    total: Number(r.totalAmount),
    paid: Number(r.paidAmount),
    due: Number(r.dueAmount),
  }));
}

function csvCell(v: string | number): string {
  const s = String(v);
  // Formula-injection guard: text starting with = + - @ is prefixed with '.
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: ExportRow[]): Buffer {
  const lines = [INVOICE_EXPORT_COLUMNS.map((c) => csvCell(c.label)).join(',')];
  for (const r of rows) lines.push(INVOICE_EXPORT_COLUMNS.map((c) => csvCell(c.key in r ? (typeof r[c.key] === 'number' ? (r[c.key] as number).toFixed(2) : r[c.key]) : '')).join(','));
  // BOM so Excel opens Bangla names as UTF-8.
  return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(`${lines.join('\r\n')}\r\n`, 'utf8')]);
}

export async function toXlsx(rows: ExportRow[], title = 'Invoices'): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PeopleNIT SMS';
  const ws = wb.addWorksheet(title.slice(0, 31));
  ws.columns = INVOICE_EXPORT_COLUMNS.map((c) => ({ header: c.label, key: c.key, width: c.width }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  for (const r of rows) ws.addRow(r);
  for (const c of INVOICE_EXPORT_COLUMNS) if ('money' in c && c.money) ws.getColumn(c.key).numFmt = '#,##0.00';
  if (rows.length) {
    const totalRow = ws.addRow({
      invoiceNo: 'Total',
      total: rows.reduce((s, r) => s + Number(r.total), 0),
      paid: rows.reduce((s, r) => s + Number(r.paid), 0),
      due: rows.reduce((s, r) => s + Number(r.due), 0),
    });
    totalRow.font = { bold: true };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export const EXPORT_CONTENT_TYPES: Record<InvoiceExportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
};
