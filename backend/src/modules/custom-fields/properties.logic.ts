// =============================================================================
// T17 property engine — pure logic (no I/O). Types, value coercion and
// validation, safe type changes, auto-ID formats, the formula parser and the
// per-property view/edit rules. Unit-tested in tests/properties-logic.test.ts.
//
// Values live in <Model>.customFields JSON as { [key]: value }:
//   text, textarea, phone, email, url, autoId  → string
//   number, currency, percent                  → number
//   date → 'YYYY-MM-DD'; datetime → ISO string
//   select, radio → option value; multiselect → string[]
//   boolean → true | false
//   file → string[] (FileObject ids); image → string (FileObject id)
//   user → { id, label } (staff User); record → { id, label }
//   formula → never stored (computed at read time)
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

export function isPropertyType(v: unknown): v is PropertyType {
  return typeof v === 'string' && (PROPERTY_TYPES as readonly string[]).includes(v);
}

/** Types whose value the server sets (never accepted from a form). */
export const READ_ONLY_TYPES: readonly PropertyType[] = ['autoId', 'formula'];
export const OPTION_TYPES: readonly PropertyType[] = ['select', 'multiselect', 'radio'];
export const NUMERIC_TYPES: readonly PropertyType[] = ['number', 'currency', 'percent'];

export const VISIBILITIES = ['ALL_STAFF', 'ROLES', 'ADMIN_ONLY'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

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
  /** record: target entity key (e.g. STUDENT). */
  target?: string;
  /** autoId: e.g. "STU-{YYYY}-{0000}". */
  format?: string;
  /** autoId: last number handed out (server-owned). */
  counter?: number;
  /** formula: arithmetic over number/currency/percent keys. */
  expression?: string;
  /** file: max files (default 10). */
  maxFiles?: number;
}

export interface PropertyDef {
  key: string;
  label: string;
  labelBn?: string | null;
  type: string;
  /** Legacy (pre-T17) select options: string[]. */
  options?: unknown;
  required: boolean;
  isUnique?: boolean;
  validation?: unknown;
  config?: unknown;
  defaultValue?: unknown;
  visibility?: string | null;
  viewRoles?: unknown;
  editRoles?: unknown;
  branchIds?: unknown;
  archivedAt?: Date | string | null;
  showOnCreate?: boolean;
  showOnEdit?: boolean;
}

export type PropertyValue = string | number | boolean | string[] | { id: string; label: string } | null;
export type PropertyValues = Record<string, unknown>;

export interface PropertyIssue {
  field: string;
  message: string;
}

export interface PropertyChange {
  key: string;
  oldValue: unknown;
  newValue: unknown;
}

// ── helpers ─────────────────────────────────────────────────────────────────

const MAX_TEXT = 1000;
const MAX_TEXTAREA = 5000;
const ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

export function isBlank(v: unknown): boolean {
  return (
    v === undefined ||
    v === null ||
    (typeof v === 'string' && v.trim() === '') ||
    (Array.isArray(v) && v.length === 0)
  );
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (isBlank(a) && isBlank(b)) return true;
  // Associations ({ id, label }) are the same when they point at the same record.
  if (isObj(a) && isObj(b) && typeof a.id === 'string' && typeof b.id === 'string') return a.id === b.id;
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export function rolesOf(v: unknown): string[] {
  return stringList(v);
}

export function validationOf(def: Pick<PropertyDef, 'validation'>): PropertyValidation {
  return isObj(def.validation) ? (def.validation as PropertyValidation) : {};
}

export function configOf(def: Pick<PropertyDef, 'config'>): PropertyConfig {
  return isObj(def.config) ? (def.config as PropertyConfig) : {};
}

const num = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/** Options: T17 config.options, else the legacy string[] column. */
export function optionsOf(def: Pick<PropertyDef, 'options' | 'config'>): PropertyOption[] {
  const cfg = configOf(def);
  if (Array.isArray(cfg.options)) {
    return cfg.options
      .filter((o) => isObj(o) && typeof o.value === 'string')
      .map((o) => ({ value: o.value, label: typeof o.label === 'string' && o.label ? o.label : o.value, labelBn: o.labelBn ?? null }));
  }
  return stringList(def.options).map((o) => ({ value: o, label: o, labelBn: null }));
}

/** Cleans an options list from the editor: trims, fills value from label, drops blanks/duplicates. */
export function normalizeOptions(input: unknown): { options: PropertyOption[]; error?: string } {
  if (!Array.isArray(input)) return { options: [] };
  const out: PropertyOption[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    const o = typeof raw === 'string' ? { value: raw, label: raw } : isObj(raw) ? raw : null;
    if (!o) continue;
    const label = typeof o.label === 'string' ? o.label.trim() : '';
    const value = (typeof o.value === 'string' && o.value.trim() ? o.value.trim() : label).slice(0, 100);
    if (!value) continue;
    if (seen.has(value)) return { options: out, error: `Option "${value}" is listed twice` };
    seen.add(value);
    const labelBn = typeof o.labelBn === 'string' && o.labelBn.trim() ? o.labelBn.trim().slice(0, 100) : null;
    out.push({ value, label: (label || value).slice(0, 100), labelBn });
  }
  if (out.length > 200) return { options: out.slice(0, 200), error: 'A property can have at most 200 options' };
  return { options: out };
}

function safeRegex(pattern: string): RegExp | null {
  if (pattern.length > 200) return null;
  try {
    return new RegExp(`^(?:${pattern})$`, 'u');
  } catch {
    return null;
  }
}

// ── phone ───────────────────────────────────────────────────────────────────

/**
 * Bangladesh-friendly phone normalisation. BD mobiles in any common form
 * (01712-345678, +880 1712 345678, 8801712345678) become 01712345678;
 * other international numbers keep a leading + and 7–15 digits.
 */
export function normalizePhone(raw: string): { value?: string; error?: string } {
  const s = raw.trim();
  if (!/^[+\d\s().-]+$/.test(s)) return { error: 'must contain only digits, spaces, dashes and an optional +' };
  const plus = s.startsWith('+');
  const digits = s.replace(/\D/g, '');
  const bd = /^(?:880|0)?(1[3-9]\d{8})$/.exec(digits);
  if (bd && (!plus || digits.startsWith('880'))) return { value: `0${bd[1]}` };
  if (!plus && /^0?1\d*$/.test(digits) && digits.length <= 12) return { error: 'must be an 11-digit mobile number like 01712345678' };
  if (digits.length < 7 || digits.length > 15) return { error: 'must have 7 to 15 digits' };
  return { value: plus ? `+${digits}` : digits };
}

// ── coercion ────────────────────────────────────────────────────────────────

/** Coerces one submitted value. null = empty. Shape only (existence of files/users/records is checked by the service). */
export function coerceValue(def: PropertyDef, raw: unknown): { value?: PropertyValue; error?: string } {
  const label = def.label;
  const v = validationOf(def);
  const type = def.type as PropertyType;
  if (READ_ONLY_TYPES.includes(type)) return { error: `${label} is set automatically` };
  if (isBlank(raw)) return { value: null };

  switch (type) {
    case 'text':
    case 'textarea': {
      if (typeof raw !== 'string' && typeof raw !== 'number') return { error: `${label} must be text` };
      const s = type === 'text' ? String(raw).trim().replace(/\s*\n\s*/g, ' ') : String(raw).trim();
      const max = Math.min(num(v.maxLength) ?? Infinity, type === 'text' ? MAX_TEXT : MAX_TEXTAREA);
      const min = num(v.minLength);
      if (s.length > max) return { error: `${label} must be at most ${max} characters` };
      if (min !== undefined && s.length < min) return { error: `${label} must be at least ${min} characters` };
      if (v.pattern) {
        const re = safeRegex(v.pattern);
        if (re && !re.test(s)) return { error: `${label} is not in the expected format` };
      }
      return { value: s };
    }
    case 'number':
    case 'currency':
    case 'percent': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim().replace(/,/g, '')) : NaN;
      if (!Number.isFinite(n)) return { error: `${label} must be a number` };
      const decimals = num(v.decimals) ?? (type === 'currency' ? 2 : undefined);
      const value = decimals !== undefined ? Number(n.toFixed(Math.max(0, Math.min(6, decimals)))) : n;
      const min = num(v.min) ?? (type === 'percent' ? 0 : undefined);
      const max = num(v.max) ?? (type === 'percent' ? 100 : undefined);
      if (type === 'percent' && (value < 0 || value > 100)) return { error: `${label} must be between 0 and 100` };
      if (min !== undefined && value < min) return { error: `${label} must be at least ${min}` };
      if (max !== undefined && value > max) return { error: `${label} must be at most ${max}` };
      return { value };
    }
    case 'phone': {
      if (typeof raw !== 'string' && typeof raw !== 'number') return { error: `${label} must be a phone number` };
      const r = normalizePhone(String(raw));
      return r.error ? { error: `${label} ${r.error}` } : { value: r.value! };
    }
    case 'email': {
      if (typeof raw !== 'string') return { error: `${label} must be an email address` };
      const s = raw.trim().toLowerCase();
      if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return { error: `${label} must be a valid email address` };
      return { value: s };
    }
    case 'url': {
      if (typeof raw !== 'string') return { error: `${label} must be a web address` };
      let s = raw.trim();
      if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
      try {
        const u = new URL(s);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: `${label} must start with http:// or https://` };
        if (!u.hostname.includes('.')) return { error: `${label} must be a valid web address` };
        if (s.length > 2000) return { error: `${label} is too long` };
        return { value: u.toString() };
      } catch {
        return { error: `${label} must be a valid web address` };
      }
    }
    case 'date': {
      if (typeof raw !== 'string') return { error: `${label} must be a date` };
      const iso = /^\d{4}-\d{2}-\d{2}/.exec(raw.trim())?.[0];
      if (!iso || Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) || new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso) {
        return { error: `${label} must be a valid date` };
      }
      const min = typeof v.min === 'string' ? v.min : undefined;
      const max = typeof v.max === 'string' ? v.max : undefined;
      if (min && iso < min) return { error: `${label} must be on or after ${min}` };
      if (max && iso > max) return { error: `${label} must be on or before ${max}` };
      return { value: iso };
    }
    case 'datetime': {
      if (typeof raw !== 'string' && !(raw instanceof Date)) return { error: `${label} must be a date and time` };
      const d = raw instanceof Date ? raw : new Date(raw.trim());
      if (Number.isNaN(d.getTime())) return { error: `${label} must be a valid date and time` };
      return { value: d.toISOString() };
    }
    case 'select':
    case 'radio': {
      if (typeof raw !== 'string' && typeof raw !== 'number') return { error: `${label} must be one of the options` };
      const s = String(raw).trim();
      const opts = optionsOf(def);
      const hit = opts.find((o) => o.value === s) ?? opts.find((o) => o.label === s);
      if (!hit) return { error: `${label} must be one of: ${opts.map((o) => o.label).join(', ')}` };
      return { value: hit.value };
    }
    case 'multiselect': {
      const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : null;
      if (!list) return { error: `${label} must be a list of options` };
      const opts = optionsOf(def);
      const out: string[] = [];
      for (const item of list) {
        if (typeof item !== 'string' && typeof item !== 'number') return { error: `${label} must be a list of options` };
        const s = String(item).trim();
        if (!s) continue;
        const hit = opts.find((o) => o.value === s) ?? opts.find((o) => o.label === s);
        if (!hit) return { error: `${label}: "${s}" is not one of the options` };
        if (!out.includes(hit.value)) out.push(hit.value);
      }
      if (out.length === 0) return { value: null };
      const min = num(v.min);
      const max = num(v.max);
      if (min !== undefined && out.length < min) return { error: `${label}: choose at least ${min}` };
      if (max !== undefined && out.length > max) return { error: `${label}: choose at most ${max}` };
      return { value: out };
    }
    case 'boolean': {
      if (typeof raw === 'boolean') return { value: raw };
      if (raw === 1 || raw === 0) return { value: raw === 1 };
      if (typeof raw === 'string') {
        const s = raw.trim().toLowerCase();
        if (['true', 'yes', '1', 'on', 'হ্যাঁ'].includes(s)) return { value: true };
        if (['false', 'no', '0', 'off', 'না'].includes(s)) return { value: false };
      }
      return { error: `${label} must be yes or no` };
    }
    case 'file': {
      const list = Array.isArray(raw) ? raw : [raw];
      const ids: string[] = [];
      for (const item of list) {
        const id = typeof item === 'string' ? item.trim() : isObj(item) && typeof item.id === 'string' ? item.id : '';
        if (!ID_PATTERN.test(id)) return { error: `${label} has an invalid file` };
        if (!ids.includes(id)) ids.push(id);
      }
      const max = num(configOf(def).maxFiles) ?? 10;
      if (ids.length > max) return { error: `${label} can have at most ${max} files` };
      return { value: ids };
    }
    case 'image': {
      const item = Array.isArray(raw) ? (raw.length === 1 ? raw[0] : null) : raw;
      const id = typeof item === 'string' ? item.trim() : isObj(item) && typeof item.id === 'string' ? item.id : '';
      if (!ID_PATTERN.test(id)) return { error: `${label} must be one image` };
      return { value: id };
    }
    case 'user': {
      const id = typeof raw === 'string' ? raw.trim() : isObj(raw) && typeof raw.id === 'string' ? raw.id : '';
      if (!ID_PATTERN.test(id)) return { error: `${label} must be a staff member` };
      // The label (name) is filled in by the service from the user.
      return { value: { id, label: '' } };
    }
    case 'record': {
      const id = typeof raw === 'string' ? raw.trim() : isObj(raw) && typeof raw.id === 'string' ? raw.id : '';
      if (!ID_PATTERN.test(id)) return { error: `${label} must be a record` };
      // The label is filled in by the service from the target record.
      return { value: { id, label: '' } };
    }
    default:
      return { error: `${label} has an unknown type` };
  }
}

// ── who may see / change a property ─────────────────────────────────────────

const ALL_POWERFUL = new Set(['ADMIN', 'SUPER_ADMIN']);
const NON_STAFF = new Set(['STUDENT', 'GUARDIAN']);

export function canViewProperty(def: Pick<PropertyDef, 'visibility' | 'viewRoles'>, role: string): boolean {
  if (ALL_POWERFUL.has(role)) return true;
  const visibility = def.visibility ?? 'ALL_STAFF';
  if (visibility === 'ADMIN_ONLY') return false;
  const roles = rolesOf(def.viewRoles);
  if (visibility === 'ROLES') return roles.includes(role);
  // ALL_STAFF: every staff role; students/guardians only when listed.
  return !NON_STAFF.has(role) || roles.includes(role);
}

export function canEditProperty(def: Pick<PropertyDef, 'visibility' | 'viewRoles' | 'editRoles' | 'type'>, role: string): boolean {
  if (READ_ONLY_TYPES.includes(def.type as PropertyType)) return false;
  if (ALL_POWERFUL.has(role)) return true;
  if (!canViewProperty(def, role)) return false;
  if (NON_STAFF.has(role)) return false;
  const roles = rolesOf(def.editRoles);
  return roles.length === 0 || roles.includes(role);
}

/**
 * Branch limits: a property with branchIds applies to records in those
 * branches. A record without a branch is covered when the viewer may work in
 * one of the listed branches (or is not branch-limited).
 */
export function appliesToBranch(
  def: Pick<PropertyDef, 'branchIds'>,
  recordBranchId: string | null | undefined,
  userBranchIds: string[] | null | undefined,
): boolean {
  const limit = stringList(def.branchIds);
  if (limit.length === 0) return true;
  if (recordBranchId) return limit.includes(recordBranchId);
  if (!userBranchIds) return true;
  return userBranchIds.some((b) => limit.includes(b));
}

// ── validation of a whole submission ────────────────────────────────────────

export interface ValidateOptions {
  existing?: unknown;
  isCreate?: boolean;
  enforceRequired?: boolean;
  /** May the caller change this property? Default: yes. */
  canEdit?: (def: PropertyDef) => boolean;
  /** Does this property apply to the record (branch limits)? Default: yes. */
  applies?: (def: PropertyDef) => boolean;
  /** Required check only for properties present in the submission (partial PATCH). */
  requireOnlySent?: boolean;
}

/**
 * Validates a (partial) submission against the definitions and merges it
 * over the stored values.
 *   - Keys already stored are kept (archived, hidden or unknown keys are never
 *     dropped by a save); submitted keys without a definition are ignored.
 *   - Read-only types (autoId, formula) and archived properties ignore input.
 *   - A property the caller may not edit: resubmitting the stored value is
 *     fine, a different value is an issue.
 *   - Create: default values fill properties that were not sent.
 *   - Required: checked on the merged result for active, applicable,
 *     editable properties.
 */
export function validatePropertyValues(
  defs: PropertyDef[],
  input: unknown,
  opts: ValidateOptions = {},
): { values: PropertyValues; issues: PropertyIssue[]; changes: PropertyChange[] } {
  const issues: PropertyIssue[] = [];
  const submitted = isObj(input) ? input : {};
  const existing = isObj(opts.existing) ? opts.existing : {};
  const values: PropertyValues = { ...existing };
  const canEdit = opts.canEdit ?? (() => true);
  const applies = opts.applies ?? (() => true);
  const has = (k: string) => Object.prototype.hasOwnProperty.call(submitted, k);

  for (const def of defs) {
    if (def.archivedAt) continue;
    const type = def.type as PropertyType;
    if (READ_ONLY_TYPES.includes(type)) continue;
    const field = `customFields.${def.key}`;

    let raw: unknown;
    let sent = has(def.key);
    if (sent) raw = submitted[def.key];
    else if (opts.isCreate && def.defaultValue !== undefined && def.defaultValue !== null && applies(def)) {
      raw = def.defaultValue;
      sent = true;
    }

    if (sent) {
      if (!applies(def)) continue;
      const { value, error } = coerceValue(def, raw);
      if (error) {
        issues.push({ field, message: error });
        continue;
      }
      if (!canEdit(def)) {
        if (!sameValue(value, existing[def.key]) && has(def.key)) {
          issues.push({ field, message: `You can't change ${def.label}` });
        }
        continue;
      }
      if (value === null || value === undefined) delete values[def.key];
      // Unchanged: keep the stored value as is (e.g. an association's saved label).
      else if (!sameValue(value, existing[def.key])) values[def.key] = value;
    }

    const checkRequired = opts.enforceRequired && (!opts.requireOnlySent || has(def.key));
    if (checkRequired && def.required && applies(def) && canEdit(def) && isBlank(values[def.key])) {
      issues.push({ field, message: `${def.label} is required` });
    }
  }

  const changes: PropertyChange[] = [];
  for (const key of new Set([...Object.keys(existing), ...Object.keys(values)])) {
    if (!sameValue(existing[key], values[key])) changes.push({ key, oldValue: existing[key] ?? null, newValue: values[key] ?? null });
  }
  return { values, issues, changes };
}

// ── safe type changes ───────────────────────────────────────────────────────

/** Changes that keep every stored value valid. Any change is allowed while no record uses the property. */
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

export function typeChangeCheck(from: string, to: string, usage: number): { ok: true } | { ok: false; message: string } {
  if (from === to) return { ok: true };
  if (!isPropertyType(to)) return { ok: false, message: `Unknown property type "${to}"` };
  if (to === 'autoId' || to === 'formula') {
    if (usage > 0) return { ok: false, message: `A property with saved values can't become ${to === 'autoId' ? 'an auto ID' : 'a formula'}` };
    return { ok: true };
  }
  if (usage === 0) return { ok: true };
  const safe = isPropertyType(from) ? SAFE_CHANGES[from] : [];
  if (safe.includes(to)) return { ok: true };
  const allowed = safe.length ? ` Allowed: ${safe.join(', ')}.` : '';
  return {
    ok: false,
    message: `${usage} record(s) already have a value, and changing ${from} to ${to} could make them invalid.${allowed} Create a new property instead.`,
  };
}

export function safeTypeTargets(from: string): PropertyType[] {
  return isPropertyType(from) ? [...SAFE_CHANGES[from]] : [];
}

/**
 * When a value was saved under an older (safe) type, present it in the new
 * type's shape. Used by reads; the stored value is rewritten on the next save.
 */
export function adaptStoredValue(type: string, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  switch (type) {
    case 'text':
    case 'textarea':
      if (typeof value === 'number' || typeof value === 'boolean') return String(value);
      if (Array.isArray(value)) return value.join(', ');
      if (isObj(value) && typeof value.label === 'string') return value.label;
      return value;
    case 'multiselect':
      return typeof value === 'string' ? [value] : value;
    case 'datetime':
      return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value;
    case 'file':
      return typeof value === 'string' ? [value] : value;
    default:
      return value;
  }
}

// ── auto ID ─────────────────────────────────────────────────────────────────

export const DEFAULT_AUTO_ID_FORMAT = '{0000}';

/** Valid: at most 40 chars, one counter token {0…0} (1–10 zeros), date tokens {YYYY} {YY} {MM} {DD}, letters/digits/-_/. */
export function checkAutoIdFormat(format: string): string | null {
  if (!format || format.length > 40) return 'The ID format must be 1 to 40 characters';
  const counters = format.match(/\{0{1,10}\}/g) ?? [];
  if (counters.length !== 1) return 'The ID format needs exactly one number part like {0000}';
  const rest = format.replace(/\{(?:0{1,10}|YYYY|YY|MM|DD)\}/g, '');
  if (!/^[A-Za-z0-9\-_/.]*$/.test(rest)) return 'The ID format may only use letters, digits, - _ / . and the {YYYY} {YY} {MM} {DD} {0000} parts';
  return null;
}

export function formatAutoId(format: string | undefined | null, counter: number, at: Date = new Date()): string {
  const f = format && !checkAutoIdFormat(format) ? format : DEFAULT_AUTO_ID_FORMAT;
  const yyyy = String(at.getUTCFullYear());
  const mm = String(at.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(at.getUTCDate()).padStart(2, '0');
  return f
    .replace(/\{YYYY\}/g, yyyy)
    .replace(/\{YY\}/g, yyyy.slice(2))
    .replace(/\{MM\}/g, mm)
    .replace(/\{DD\}/g, dd)
    .replace(/\{(0{1,10})\}/, (_m, zeros: string) => String(counter).padStart(zeros.length, '0'));
}

// ── formula: a tiny arithmetic parser (never eval / Function) ───────────────

type Token = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: '+' | '-' | '*' | '/' | '(' | ')' };
export type FormulaNode =
  | { k: 'num'; v: number }
  | { k: 'ref'; key: string }
  | { k: 'neg'; e: FormulaNode }
  | { k: 'bin'; op: '+' | '-' | '*' | '/'; l: FormulaNode; r: FormulaNode };

const MAX_FORMULA = 500;
const MAX_DEPTH = 40;

export function tokenizeFormula(src: string): Token[] {
  if (typeof src !== 'string' || src.length === 0) throw new Error('The formula is empty');
  if (src.length > MAX_FORMULA) throw new Error(`The formula must be at most ${MAX_FORMULA} characters`);
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      i++;
      continue;
    }
    if ('+-*/()'.includes(c)) {
      out.push({ t: 'op', v: c as '+' });
      i++;
      continue;
    }
    const n = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(src.slice(i));
    if (n) {
      out.push({ t: 'num', v: Number(n[0]) });
      i += n[0].length;
      continue;
    }
    const id = /^[a-z][a-z0-9_]{0,39}/.exec(src.slice(i));
    if (id) {
      out.push({ t: 'id', v: id[0] });
      i += id[0].length;
      continue;
    }
    throw new Error(`The formula can only use numbers, property keys, + - * / and brackets (found "${c}")`);
  }
  return out;
}

export function parseFormula(src: string): FormulaNode {
  const tokens = tokenizeFormula(src);
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;

  function expr(depth: number): FormulaNode {
    if (depth > MAX_DEPTH) throw new Error('The formula is nested too deeply');
    let left = term(depth);
    while (isOp('+') || isOp('-')) {
      const op = (tokens[pos++] as { v: '+' | '-' }).v;
      left = { k: 'bin', op, l: left, r: term(depth) };
    }
    return left;
  }
  function term(depth: number): FormulaNode {
    let left = unary(depth);
    while (isOp('*') || isOp('/')) {
      const op = (tokens[pos++] as { v: '*' | '/' }).v;
      left = { k: 'bin', op, l: left, r: unary(depth) };
    }
    return left;
  }
  function unary(depth: number): FormulaNode {
    if (isOp('-')) {
      pos++;
      return { k: 'neg', e: unary(depth + 1) };
    }
    if (isOp('+')) {
      pos++;
      return unary(depth + 1);
    }
    return primary(depth);
  }
  function primary(depth: number): FormulaNode {
    const tok = tokens[pos];
    if (!tok) throw new Error('The formula ends too early');
    if (tok.t === 'num') {
      pos++;
      return { k: 'num', v: tok.v };
    }
    if (tok.t === 'id') {
      pos++;
      return { k: 'ref', key: tok.v };
    }
    if (tok.v === '(') {
      pos++;
      const e = expr(depth + 1);
      if (!isOp(')')) throw new Error('A bracket is not closed');
      pos++;
      return e;
    }
    throw new Error(`Unexpected "${tok.v}" in the formula`);
  }

  const tree = expr(0);
  if (pos !== tokens.length) throw new Error(`Unexpected "${(tokens[pos] as { v: unknown }).v}" in the formula`);
  return tree;
}

export function formulaRefs(node: FormulaNode, out: Set<string> = new Set()): Set<string> {
  if (node.k === 'ref') out.add(node.key);
  else if (node.k === 'neg') formulaRefs(node.e, out);
  else if (node.k === 'bin') {
    formulaRefs(node.l, out);
    formulaRefs(node.r, out);
  }
  return out;
}

/** null when a referenced value is missing or not a number, or on division by zero. */
export function evaluateFormula(node: FormulaNode, values: Record<string, unknown>): number | null {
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
      if (r === 0) return null;
      return l / r;
    }
  }
}

/** Checks a formula against the object's numeric properties. Returns an error message or null. */
export function checkFormula(expression: string, numericKeys: string[]): string | null {
  try {
    const refs = formulaRefs(parseFormula(expression));
    const unknown = [...refs].filter((k) => !numericKeys.includes(k));
    if (unknown.length) return `The formula uses ${unknown.join(', ')}, which is not a number, currency or percent property of this object`;
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Formula values for a record (computed at read time, rounded to config/validation decimals, default 2). */
export function computeFormulas(defs: PropertyDef[], values: Record<string, unknown>): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const def of defs) {
    if (def.type !== 'formula' || def.archivedAt) continue;
    const expression = configOf(def).expression;
    if (!expression) continue;
    try {
      const r = evaluateFormula(parseFormula(expression), values);
      const decimals = num(validationOf(def).decimals) ?? 2;
      out[def.key] = r === null || !Number.isFinite(r) ? null : Number(r.toFixed(Math.max(0, Math.min(6, decimals))));
    } catch {
      out[def.key] = null;
    }
  }
  return out;
}

// ── keys ────────────────────────────────────────────────────────────────────

export const PROPERTY_KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

export function keyFromLabel(label: string): string {
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!base) return 'field';
  return /^[a-z]/.test(base) ? base : `field_${base}`.slice(0, 40);
}

/** What a viewer may read: hidden properties removed, formulas computed, old-type values adapted. */
export function presentValues(
  defs: PropertyDef[],
  stored: unknown,
  canView: (def: PropertyDef) => boolean,
): Record<string, unknown> {
  const src = isObj(stored) ? stored : {};
  const out: Record<string, unknown> = {};
  const byKey = new Map(defs.map((d) => [d.key, d]));
  for (const [k, v] of Object.entries(src)) {
    const def = byKey.get(k);
    // Unknown keys (deleted definitions) are not shown.
    if (!def || !canView(def)) continue;
    out[k] = adaptStoredValue(def.type, v);
  }
  const formulas = computeFormulas(defs, src);
  for (const [k, v] of Object.entries(formulas)) {
    const def = byKey.get(k)!;
    if (canView(def)) out[k] = v;
  }
  return out;
}
