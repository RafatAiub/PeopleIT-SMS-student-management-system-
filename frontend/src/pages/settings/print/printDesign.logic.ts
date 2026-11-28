// P3 print designer — pure helpers (unit-tested in __tests__/print-design-logic.test.ts).
// Settings mirror backend/src/modules/print-templates/printTemplate.settings.ts.

export type PrintDocType = 'INVOICE' | 'RECEIPT';
export type PaperSize = 'A4' | 'A5' | 'A4_2COPY' | 'THERMAL_80';
export type PrintLanguage = 'en' | 'bn' | 'bilingual';

export interface TemplateFields {
  studentPhoto: boolean;
  studentId: boolean;
  roll: boolean;
  classSection: boolean;
  guardianName: boolean;
  month: boolean;
  dueDate: boolean;
  items: boolean;
  discounts: boolean;
  previousDues: boolean;
  paymentMethod: boolean;
  collector: boolean;
  amountInWords: boolean;
  paymentHistory: boolean;
  notes: boolean;
}

export interface TemplateSettings {
  version: number;
  language: PrintLanguage;
  banglaDigits: boolean;
  paper: PaperSize;
  fontSize: number;
  accentColor: string;
  title: string;
  header: {
    showLogo: boolean;
    showName: boolean;
    showNameBn: boolean;
    showAddress: boolean;
    showPhone: boolean;
    showEmail: boolean;
    showEiin: boolean;
    customLines: string[];
  };
  fields: TemplateFields;
  signatures: Array<{ label: string; image?: string | null }>;
  footerNote: string;
  watermark: 'NONE' | 'AUTO';
  copyLabels: { office: string; student: string };
}

export interface PrintTemplateView {
  id: string | null;
  docType: PrintDocType;
  name: string;
  isDefault: boolean;
  builtIn: boolean;
  settings: TemplateSettings;
  updatedAt: string | null;
}

export interface KV { label: string; value: string; strong?: boolean }
export interface DocTable { headers: string[]; rows: string[][]; widths: number[]; align: Array<'left' | 'right'> }
export interface DocModel {
  docType: PrintDocType;
  paper: PaperSize;
  language: PrintLanguage;
  accentColor: string;
  fontSize: number;
  header: { logoUrl: string | null; name: string | null; nameAlt: string | null; lines: string[] };
  title: string;
  meta: KV[];
  party: KV[];
  photoUrl: string | null;
  banner: string | null;
  table: DocTable | null;
  totals: KV[];
  amountInWords: string | null;
  payments: DocTable | null;
  notes: string | null;
  signatures: Array<{ label: string; image: string | null }>;
  footer: string | null;
  watermark: string | null;
  copyLabels: { office: string; student: string };
}

export const PAPER_OPTIONS: Array<{ value: PaperSize; label: string }> = [
  { value: 'A4', label: 'A4 (one per page)' },
  { value: 'A5', label: 'A5 (half page)' },
  { value: 'A4_2COPY', label: 'A4 – 2 copies (office + student)' },
  { value: 'THERMAL_80', label: '80 mm thermal receipt' },
];

export const LANGUAGE_OPTIONS: Array<{ value: PrintLanguage; label: string }> = [
  { value: 'bilingual', label: 'Bangla + English' },
  { value: 'bn', label: 'Bangla' },
  { value: 'en', label: 'English' },
];

export const FIELD_OPTIONS: Array<{ key: keyof TemplateFields; label: string; only?: PrintDocType }> = [
  { key: 'studentPhoto', label: 'Student photo' },
  { key: 'studentId', label: 'Student ID' },
  { key: 'roll', label: 'Roll' },
  { key: 'classSection', label: 'Class / section' },
  { key: 'guardianName', label: 'Guardian name' },
  { key: 'month', label: 'Billing month' },
  { key: 'dueDate', label: 'Due date', only: 'INVOICE' },
  { key: 'items', label: 'Itemised fee lines' },
  { key: 'discounts', label: 'Discounts' },
  { key: 'previousDues', label: 'Previous dues' },
  { key: 'paymentMethod', label: 'Payment method' },
  { key: 'collector', label: 'Collected by', only: 'RECEIPT' },
  { key: 'amountInWords', label: 'Amount in words' },
  { key: 'paymentHistory', label: 'Payment history', only: 'INVOICE' },
  { key: 'notes', label: 'Notes' },
];

/** Immutable deep set: setIn(s, ['header', 'showLogo'], false). */
export function setIn<T>(obj: T, path: Array<string | number>, value: unknown): T {
  if (path.length === 0) return value as T;
  const [head, ...rest] = path;
  const source = (obj ?? (typeof head === 'number' ? [] : {})) as Record<string | number, unknown>;
  const copy: Record<string | number, unknown> | unknown[] = Array.isArray(source) ? [...source] : { ...source };
  (copy as Record<string | number, unknown>)[head] = setIn((source as Record<string | number, unknown>)[head], rest, value);
  return copy as T;
}

/** True when two settings objects differ (order-insensitive for object keys). */
export function settingsChanged(a: TemplateSettings | null | undefined, b: TemplateSettings | null | undefined): boolean {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm((v as Record<string, unknown>)[k])]));
    return v;
  };
  return JSON.stringify(norm(a)) !== JSON.stringify(norm(b));
}

/** Bangla digits only make sense when the language is Bangla. */
export function normaliseSettings(s: TemplateSettings): TemplateSettings {
  const fontSize = Math.min(14, Math.max(7, Math.round(s.fontSize * 2) / 2));
  return {
    ...s,
    fontSize,
    banglaDigits: s.language === 'bn' ? s.banglaDigits : false,
    header: { ...s.header, customLines: s.header.customLines.slice(0, 4) },
    signatures: s.signatures.slice(0, 3),
  };
}

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** WCAG contrast of white text on a colour — the designer warns below 4.5. */
export function contrastOnWhite(hex: string): number {
  if (!HEX_COLOR.test(hex)) return 1;
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return 1.05 / (lum + 0.05);
}

export interface InvoiceExportFilters {
  status?: string;
  search?: string;
  classId?: string;
  sectionId?: string;
  period?: string;
  from?: string;
  to?: string;
}

/** Query string for GET /print-templates/invoices/export — empty values dropped. */
export function exportQuery(format: 'xlsx' | 'csv', filters: InvoiceExportFilters): string {
  const params = new URLSearchParams({ format });
  for (const [k, v] of Object.entries(filters)) if (typeof v === 'string' && v.trim()) params.set(k, v.trim());
  return params.toString();
}

export const BULK_PRINT_LIMIT = 500;

/** Bulk print body: explicit ids when rows are selected, otherwise the list filters. */
export function bulkPrintBody(selectedIds: string[], filters: InvoiceExportFilters, perPage: 1 | 2): Record<string, unknown> {
  if (selectedIds.length) return { invoiceIds: selectedIds.slice(0, BULK_PRINT_LIMIT), perPage };
  const body: Record<string, unknown> = { perPage };
  for (const [k, v] of Object.entries(filters)) if (typeof v === 'string' && v.trim()) body[k] = v.trim();
  return body;
}

/** Signature image upload: PNG/JPEG data URL, ≤ 200 KB. Returns an error key or null. */
export function signatureImageError(dataUrl: string): string | null {
  if (!/^data:image\/(png|jpe?g);base64,/.test(dataUrl)) return 'Use a PNG or JPEG image';
  if (dataUrl.length > 280_000) return 'Image is too large (max 200 KB)';
  return null;
}
