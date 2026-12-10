// =============================================================================
// T17 property engine — frontend types and pure helpers (no React, no I/O).
// Mirrors backend/src/modules/custom-fields/properties.logic.ts and
// properties.entities.ts. Unit-tested in lib/__tests__/properties-logic.test.ts.
// =============================================================================

export const PROPERTY_TYPES = [
  'text',
  'textarea',
  'number',
  'phone',
  'email',
  'url',
  'date',
  'datetime',
  'select',
  'multiselect',
  'radio',
  'boolean',
  'currency',
  'percent',
  'file',
  'image',
  'user',
  'record',
  'autoId',
  'formula',
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const READ_ONLY_TYPES: readonly PropertyType[] = ['autoId', 'formula'];
export const OPTION_TYPES: readonly PropertyType[] = ['select', 'multiselect', 'radio'];
export const NUMERIC_TYPES: readonly PropertyType[] = ['number', 'currency', 'percent'];
export const UNIQUE_TYPES: readonly PropertyType[] = ['text', 'phone', 'email', 'url', 'number', 'autoId'];
export const NO_DEFAULT_TYPES: readonly PropertyType[] = ['file', 'image', 'user', 'record', 'autoId', 'formula'];

/** Type picker metadata. `icon` is a lucide-react icon name. */
export const TYPE_META: Record<PropertyType, { label: string; hint: string; icon: string }> = {
  text: { label: 'Single-line text', hint: 'A short answer, like a name or code', icon: 'Type' },
  textarea: { label: 'Multi-line text', hint: 'Notes or a longer answer', icon: 'AlignLeft' },
  number: { label: 'Number', hint: 'Any number, with optional limits', icon: 'Hash' },
  phone: { label: 'Phone number', hint: 'Bangladesh mobile numbers are tidied to 01XXXXXXXXX', icon: 'Phone' },
  email: { label: 'Email', hint: 'An email address', icon: 'Mail' },
  url: { label: 'Website link', hint: 'A web address', icon: 'Link' },
  date: { label: 'Date', hint: 'A calendar date', icon: 'Calendar' },
  datetime: { label: 'Date and time', hint: 'A date with a time', icon: 'CalendarClock' },
  select: { label: 'Dropdown', hint: 'Pick one option from a list', icon: 'ChevronDownSquare' },
  multiselect: { label: 'Checkboxes', hint: 'Pick several options', icon: 'ListChecks' },
  radio: { label: 'Radio buttons', hint: 'Pick one option, all shown at once', icon: 'CircleDot' },
  boolean: { label: 'Yes / no', hint: 'A single switch', icon: 'ToggleLeft' },
  currency: { label: 'Money', hint: 'An amount in taka (2 decimals)', icon: 'Banknote' },
  percent: { label: 'Percent', hint: 'A number from 0 to 100', icon: 'Percent' },
  file: { label: 'Files', hint: 'Upload one or more documents', icon: 'Paperclip' },
  image: { label: 'Image', hint: 'Upload one photo or scan', icon: 'Image' },
  user: { label: 'Staff member', hint: 'Link to a teacher or staff user', icon: 'UserRound' },
  record: { label: 'Linked record', hint: 'Link to a student, guardian, class…', icon: 'Link2' },
  autoId: { label: 'Auto ID', hint: 'A number given automatically, like STU-2026-0001', icon: 'Fingerprint' },
  formula: { label: 'Formula', hint: 'Calculated from number properties', icon: 'Sigma' },
};

export type ObjectCategory = 'students' | 'academics' | 'finance' | 'hr' | 'other';

export const OBJECT_CATEGORIES: { key: ObjectCategory; label: string }[] = [
  { key: 'students', label: 'Students & admissions' },
  { key: 'academics', label: 'Academics' },
  { key: 'finance', label: 'Finance' },
  { key: 'hr', label: 'HR' },
  { key: 'other', label: 'Other' },
];

export interface PropertyObject {
  key: string;
  label: string;
  labelBn: string;
  category: ObjectCategory;
}

/** Same list and order as backend properties.entities.ts (the server also serves it at GET /properties/objects). */
export const OBJECTS: PropertyObject[] = [
  { key: 'STUDENT', label: 'Students', labelBn: 'শিক্ষার্থী', category: 'students' },
  { key: 'GUARDIAN', label: 'Guardians', labelBn: 'অভিভাবক', category: 'students' },
  { key: 'FAMILY', label: 'Families', labelBn: 'পরিবার', category: 'students' },
  { key: 'ENQUIRY', label: 'Admission enquiries', labelBn: 'ভর্তি অনুসন্ধান', category: 'students' },
  { key: 'CLASS', label: 'Classes', labelBn: 'শ্রেণি', category: 'academics' },
  { key: 'SECTION', label: 'Sections', labelBn: 'শাখা (সেকশন)', category: 'academics' },
  { key: 'SUBJECT', label: 'Subjects', labelBn: 'বিষয়', category: 'academics' },
  { key: 'EXAM', label: 'Exams', labelBn: 'পরীক্ষা', category: 'academics' },
  { key: 'COURSE', label: 'Online courses', labelBn: 'অনলাইন কোর্স', category: 'academics' },
  { key: 'FEE_CATEGORY', label: 'Fee types', labelBn: 'ফি-এর ধরন', category: 'finance' },
  { key: 'INVOICE', label: 'Invoices', labelBn: 'ইনভয়েস', category: 'finance' },
  { key: 'PAYMENT', label: 'Payments', labelBn: 'পেমেন্ট', category: 'finance' },
  { key: 'CONCESSION', label: 'Concessions', labelBn: 'ছাড়', category: 'finance' },
  { key: 'EXPENSE', label: 'Income & expenses', labelBn: 'আয় ও ব্যয়', category: 'finance' },
  { key: 'TEACHER', label: 'Teachers', labelBn: 'শিক্ষক', category: 'hr' },
  { key: 'STAFF', label: 'Staff', labelBn: 'কর্মী', category: 'hr' },
  { key: 'LEAVE_REQUEST', label: 'Leave requests', labelBn: 'ছুটির আবেদন', category: 'hr' },
  { key: 'PAYROLL', label: 'Payroll records', labelBn: 'বেতন রেকর্ড', category: 'hr' },
  { key: 'INSTITUTION', label: 'School', labelBn: 'প্রতিষ্ঠান', category: 'other' },
  { key: 'BRANCH', label: 'Branches', labelBn: 'শাখা', category: 'other' },
  { key: 'LIBRARY_BOOK', label: 'Library books', labelBn: 'লাইব্রেরির বই', category: 'other' },
  { key: 'ASSET', label: 'Assets', labelBn: 'সম্পদ', category: 'other' },
  { key: 'TRANSPORT_VEHICLE', label: 'Vehicles', labelBn: 'যানবাহন', category: 'other' },
  { key: 'TRANSPORT_ROUTE', label: 'Transport routes', labelBn: 'পরিবহন রুট', category: 'other' },
  { key: 'EVENT', label: 'Events', labelBn: 'ইভেন্ট', category: 'other' },
  { key: 'SUPPORT_TICKET', label: 'Support tickets', labelBn: 'সাপোর্ট টিকিট', category: 'other' },
];

export const objectByKey = (key: string) => OBJECTS.find((o) => o.key === key);

export const VISIBILITIES = ['ALL_STAFF', 'ROLES', 'ADMIN_ONLY'] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export const PROPERTY_ROLES = ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT', 'STUDENT', 'GUARDIAN'] as const;

export interface PropertyOption {
  value: string;
  label: string;
  labelBn?: string | null;
}

export interface PropertyValidation {
  min?: number | string | null;
  max?: number | string | null;
  minLength?: number | null;
  maxLength?: number | null;
  pattern?: string | null;
  decimals?: number | null;
  currency?: string | null;
}

export interface PropertyConfig {
  options?: PropertyOption[];
  target?: string;
  format?: string;
  expression?: string;
  maxFiles?: number;
}

/** GET /properties/definitions item. */
export interface PropertyDefinition {
  id: string;
  entity: string;
  key: string;
  label: string;
  labelBn: string | null;
  type: PropertyType;
  options: PropertyOption[];
  required: boolean;
  sortOrder: number;
  groupId: string | null;
  description: string | null;
  placeholder: string | null;
  helpText: string | null;
  defaultValue: unknown;
  isUnique: boolean;
  isSystem: boolean;
  archivedAt: string | null;
  visibility: Visibility;
  viewRoles: string[] | null;
  editRoles: string[] | null;
  branchIds: string[] | null;
  showOnCreate: boolean;
  showOnEdit: boolean;
  showInTable: boolean;
  validation: PropertyValidation | null;
  config: PropertyConfig | null;
  usage: number;
  canView: boolean;
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyGroup {
  id: string;
  entity: string;
  name: string;
  nameBn: string | null;
  sortOrder: number;
  isSystem: boolean;
}

/** { id, label } for user and record properties. */
export interface RefValue {
  id: string;
  label: string;
}

export type PropertyValues = Record<string, unknown>;

export interface RecordActivityItem {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  field: string | null;
  fieldLabel: string | null;
  fieldLabelBn: string | null;
  fieldType: PropertyType | null;
  oldValue: unknown;
  newValue: unknown;
  summary: string | null;
  actorId: string | null;
  actorName: string | null;
  createdAt: string;
}

// ── safe type changes (same matrix as the backend) ──────────────────────────

const SAFE_CHANGES: Record<PropertyType, readonly PropertyType[]> = {
  text: ['textarea'],
  textarea: ['text'],
  phone: ['text', 'textarea'],
  email: ['text', 'textarea'],
  url: ['text', 'textarea'],
  number: ['currency', 'percent', 'text', 'textarea'],
  currency: ['number', 'text', 'textarea'],
  percent: ['number', 'currency', 'text', 'textarea'],
  select: ['radio', 'multiselect', 'text', 'textarea'],
  radio: ['select', 'multiselect', 'text', 'textarea'],
  multiselect: [],
  date: ['datetime', 'text', 'textarea'],
  datetime: [],
  boolean: [],
  file: [],
  image: ['file'],
  user: [],
  record: [],
  autoId: ['text', 'textarea'],
  formula: [],
};

/** Types a property may change to: anything while unused, else the safe list. */
export function allowedTypeChanges(from: PropertyType, usage: number): PropertyType[] {
  if (usage === 0) return [...PROPERTY_TYPES];
  return [from, ...SAFE_CHANGES[from]];
}

// ── localisation helpers ────────────────────────────────────────────────────

export function propertyLabel(def: Pick<PropertyDefinition, 'label' | 'labelBn'>, lang: string): string {
  return lang === 'bn' && def.labelBn ? def.labelBn : def.label;
}

export function optionLabel(def: Pick<PropertyDefinition, 'options'>, value: unknown, lang: string): string {
  const o = def.options.find((x) => x.value === value);
  if (!o) return value === null || value === undefined ? '' : String(value);
  return lang === 'bn' && o.labelBn ? o.labelBn : o.label;
}

export function keyFromLabel(label: string): string {
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!base) return '';
  return /^[a-z]/.test(base) ? base : `field_${base}`.slice(0, 40);
}

export const KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

// ── display (table cells, CSV, record view) ─────────────────────────────────

export interface FormatOptions {
  lang?: string;
  /** Currency/number formatter (lib/i18n formatCurrency); plain toFixed(2) when absent. */
  formatMoney?: (n: number) => string;
  formatNumber?: (n: number) => string;
  formatDate?: (iso: string) => string;
  yes?: string;
  no?: string;
}

const isRef = (v: unknown): v is RefValue => !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as RefValue).id === 'string';

/** Plain-text value for tables and CSV export ('' when empty). Files show a count. */
export function formatPropertyValue(def: Pick<PropertyDefinition, 'type' | 'options'>, value: unknown, opts: FormatOptions = {}): string {
  if (value === null || value === undefined || value === '') return '';
  const lang = opts.lang ?? 'en';
  switch (def.type) {
    case 'number':
      return typeof value === 'number' ? (opts.formatNumber ? opts.formatNumber(value) : String(value)) : String(value);
    case 'currency':
      return typeof value === 'number' ? (opts.formatMoney ? opts.formatMoney(value) : value.toFixed(2)) : String(value);
    case 'percent':
      return typeof value === 'number' ? `${opts.formatNumber ? opts.formatNumber(value) : value}%` : String(value);
    case 'formula':
      return typeof value === 'number' ? (opts.formatNumber ? opts.formatNumber(value) : String(value)) : '';
    case 'boolean':
      return value === true ? (opts.yes ?? 'Yes') : value === false ? (opts.no ?? 'No') : String(value);
    case 'select':
    case 'radio':
      return optionLabel(def, value, lang);
    case 'multiselect':
      return Array.isArray(value) ? value.map((v) => optionLabel(def, v, lang)).join(', ') : optionLabel(def, value, lang);
    case 'date':
      return typeof value === 'string' && opts.formatDate ? opts.formatDate(value) : String(value);
    case 'datetime':
      if (typeof value !== 'string') return String(value);
      return opts.formatDate ? opts.formatDate(value) : value.replace('T', ' ').slice(0, 16);
    case 'file':
      return Array.isArray(value) ? `${value.length} file${value.length === 1 ? '' : 's'}` : '1 file';
    case 'image':
      return '1 image';
    case 'user':
    case 'record':
      return isRef(value) ? value.label || value.id : String(value);
    default:
      if (Array.isArray(value)) return value.join(', ');
      if (isRef(value)) return value.label;
      return String(value);
  }
}

// ── column / export adapter (reusable by any list) ──────────────────────────

export interface PropertyColumn {
  /** Stable column id: `cf:<key>`. */
  id: string;
  key: string;
  header: string;
  type: PropertyType;
  def: PropertyDefinition;
}

/** Optional list columns: active, viewable properties marked "show in table", in property order. */
export function propertyColumns(defs: PropertyDefinition[] | undefined, lang = 'en'): PropertyColumn[] {
  return (defs ?? [])
    .filter((d) => d.showInTable && !d.archivedAt && d.canView !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((d) => ({ id: `cf:${d.key}`, key: d.key, header: propertyLabel(d, lang), type: d.type, def: d }));
}

/** Cell text of a property column for a row whose stored values sit in row.customFields. */
export function propertyCell(col: PropertyColumn, row: { customFields?: unknown } | null | undefined, opts: FormatOptions = {}): string {
  const cf = row?.customFields;
  if (!cf || typeof cf !== 'object' || Array.isArray(cf)) return '';
  return formatPropertyValue(col.def, (cf as Record<string, unknown>)[col.key], opts);
}

/** Extra CSV headers and a row mapper to append property values to an export. */
export function propertyExport(cols: PropertyColumn[], opts: FormatOptions = {}) {
  return {
    headers: cols.map((c) => c.header),
    row: (row: { customFields?: unknown } | null | undefined) => cols.map((c) => propertyCell(c, row, opts)),
  };
}

/** Column visibility saved per list in localStorage ("cf:<key>" ids). */
export function loadVisibleColumns(storageKey: string): string[] | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null;
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

export function saveVisibleColumns(storageKey: string, ids: string[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(ids));
  } catch {
    /* private mode */
  }
}

// ── formula preview (same grammar as the backend; never eval) ───────────────

type Node = { k: 'num'; v: number } | { k: 'ref'; key: string } | { k: 'neg'; e: Node } | { k: 'bin'; op: string; l: Node; r: Node };

export function parseFormula(src: string): Node {
  const tokens: (string | number)[] = [];
  let i = 0;
  if (!src.trim()) throw new Error('The formula is empty');
  if (src.length > 500) throw new Error('The formula must be at most 500 characters');
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if ('+-*/()'.includes(c)) {
      tokens.push(c);
      i++;
      continue;
    }
    const n = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(src.slice(i));
    if (n) {
      tokens.push(Number(n[0]));
      i += n[0].length;
      continue;
    }
    const id = /^[a-z][a-z0-9_]{0,39}/.exec(src.slice(i));
    if (id) {
      tokens.push(`#${id[0]}`);
      i += id[0].length;
      continue;
    }
    throw new Error(`The formula can only use numbers, property keys, + - * / and brackets (found "${c}")`);
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const expr = (d: number): Node => {
    if (d > 40) throw new Error('The formula is nested too deeply');
    let l = term(d);
    while (peek() === '+' || peek() === '-') {
      const op = tokens[pos++] as string;
      l = { k: 'bin', op, l, r: term(d) };
    }
    return l;
  };
  const term = (d: number): Node => {
    let l = unary(d);
    while (peek() === '*' || peek() === '/') {
      const op = tokens[pos++] as string;
      l = { k: 'bin', op, l, r: unary(d) };
    }
    return l;
  };
  const unary = (d: number): Node => {
    if (peek() === '-') {
      pos++;
      return { k: 'neg', e: unary(d + 1) };
    }
    if (peek() === '+') {
      pos++;
      return unary(d + 1);
    }
    const t = tokens[pos];
    if (t === undefined) throw new Error('The formula ends too early');
    if (typeof t === 'number') {
      pos++;
      return { k: 'num', v: t };
    }
    if (t.startsWith('#')) {
      pos++;
      return { k: 'ref', key: t.slice(1) };
    }
    if (t === '(') {
      pos++;
      const e = expr(d + 1);
      if (peek() !== ')') throw new Error('A bracket is not closed');
      pos++;
      return e;
    }
    throw new Error(`Unexpected "${t}" in the formula`);
  };
  const tree = expr(0);
  if (pos !== tokens.length) throw new Error(`Unexpected "${tokens[pos]}" in the formula`);
  return tree;
}

export function formulaRefs(node: Node, out: Set<string> = new Set()): Set<string> {
  if (node.k === 'ref') out.add(node.key);
  else if (node.k === 'neg') formulaRefs(node.e, out);
  else if (node.k === 'bin') {
    formulaRefs(node.l, out);
    formulaRefs(node.r, out);
  }
  return out;
}

export function evaluateFormula(node: Node, values: Record<string, unknown>): number | null {
  switch (node.k) {
    case 'num':
      return node.v;
    case 'ref': {
      const v = values[node.key];
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    }
    case 'neg': {
      const e = evaluateFormula(node.e, values);
      return e === null ? null : -e;
    }
    case 'bin': {
      const l = evaluateFormula(node.l, values);
      const r = evaluateFormula(node.r, values);
      if (l === null || r === null) return null;
      if (node.op === '+') return l + r;
      if (node.op === '-') return l - r;
      if (node.op === '*') return l * r;
      return r === 0 ? null : l / r;
    }
  }
}

/** Editor check: null when fine, else a message. */
export function checkFormula(expression: string, numericKeys: string[]): string | null {
  try {
    const unknown = [...formulaRefs(parseFormula(expression))].filter((k) => !numericKeys.includes(k));
    return unknown.length ? `Unknown number property: ${unknown.join(', ')}` : null;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Live value of a formula in a form (server computes the stored-side value on read). */
export function previewFormula(expression: string | undefined, values: Record<string, unknown>, decimals = 2): number | null {
  if (!expression) return null;
  try {
    const r = evaluateFormula(parseFormula(expression), values);
    return r === null || !Number.isFinite(r) ? null : Number(r.toFixed(decimals));
  } catch {
    return null;
  }
}

/** Auto-ID preview, e.g. "STU-{YYYY}-{0000}" → "STU-2026-0001". */
export function previewAutoId(format: string | undefined, counter = 1, at: Date = new Date()): string {
  const f = format || '{0000}';
  const yyyy = String(at.getFullYear());
  return f
    .replace(/\{YYYY\}/g, yyyy)
    .replace(/\{YY\}/g, yyyy.slice(2))
    .replace(/\{MM\}/g, String(at.getMonth() + 1).padStart(2, '0'))
    .replace(/\{DD\}/g, String(at.getDate()).padStart(2, '0'))
    .replace(/\{(0{1,10})\}/, (_m, z: string) => String(counter).padStart(z.length, '0'));
}

// ── forms ───────────────────────────────────────────────────────────────────

/** Properties to show in a create or edit form, in group order then property order. */
export function formProperties(
  defs: PropertyDefinition[] | undefined,
  groups: PropertyGroup[] | undefined,
  mode: 'create' | 'edit',
): { group: PropertyGroup | null; properties: PropertyDefinition[] }[] {
  const active = (defs ?? []).filter(
    (d) => !d.archivedAt && d.canView !== false && (mode === 'create' ? d.showOnCreate : d.showOnEdit) && !(mode === 'create' && d.type === 'formula'),
  );
  const ordered = [...(groups ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const out: { group: PropertyGroup | null; properties: PropertyDefinition[] }[] = [];
  for (const g of ordered) {
    const props = active.filter((d) => d.groupId === g.id).sort((a, b) => a.sortOrder - b.sortOrder);
    if (props.length) out.push({ group: g, properties: props });
  }
  const known = new Set(ordered.map((g) => g.id));
  const rest = active.filter((d) => !d.groupId || !known.has(d.groupId)).sort((a, b) => a.sortOrder - b.sortOrder);
  if (rest.length) out.push({ group: null, properties: rest });
  return out;
}

const blank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

/** Client-side checks before submit (the server repeats them). Keys → message. */
export function validateForm(defs: PropertyDefinition[], values: PropertyValues, mode: 'create' | 'edit'): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const d of defs) {
    if (d.archivedAt || READ_ONLY_TYPES.includes(d.type) || d.canEdit === false) continue;
    if (!(mode === 'create' ? d.showOnCreate : d.showOnEdit)) continue;
    const v = values[d.key];
    if (blank(v)) {
      if (d.required) errors[d.key] = `${d.label} is required`;
      continue;
    }
    if (NUMERIC_TYPES.includes(d.type)) {
      const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''));
      if (!Number.isFinite(n)) errors[d.key] = `${d.label} must be a number`;
      else if (d.type === 'percent' && (n < 0 || n > 100)) errors[d.key] = `${d.label} must be between 0 and 100`;
    }
    if (d.type === 'email' && typeof v === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) errors[d.key] = `${d.label} must be a valid email address`;
  }
  return errors;
}

/**
 * Payload for a save: only editable, active, non-read-only properties; blanks
 * sent as null so a cleared value is removed. Numbers typed as text become numbers.
 */
export function toPayload(defs: PropertyDefinition[], values: PropertyValues, mode: 'create' | 'edit'): PropertyValues {
  const out: PropertyValues = {};
  for (const d of defs) {
    if (d.archivedAt || READ_ONLY_TYPES.includes(d.type) || d.canEdit === false) continue;
    if (!(mode === 'create' ? d.showOnCreate : d.showOnEdit)) continue;
    if (!(d.key in values)) continue;
    let v = values[d.key];
    if (blank(v)) v = null;
    else if (NUMERIC_TYPES.includes(d.type) && typeof v === 'string') {
      const n = Number(v.replace(/,/g, ''));
      v = Number.isFinite(n) ? n : v;
    }
    if (mode === 'create' && v === null) continue;
    out[d.key] = v;
  }
  return out;
}

/** Initial form values for create: defaults filled in. */
export function initialValues(defs: PropertyDefinition[] | undefined, existing?: unknown): PropertyValues {
  const base = existing && typeof existing === 'object' && !Array.isArray(existing) ? { ...(existing as PropertyValues) } : {};
  if (existing) return base;
  for (const d of defs ?? []) {
    if (d.defaultValue !== null && d.defaultValue !== undefined && !(d.key in base)) base[d.key] = d.defaultValue;
  }
  return base;
}
