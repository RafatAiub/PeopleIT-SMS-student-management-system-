// =============================================================================
// Track G data tools — shared types and pure helpers (no React).
// The server (/api/v1/data-tools) is the source of truth for fields and
// validation; these helpers only shape what the UI sends.
// =============================================================================

export type FilterOp = 'is' | 'is_not' | 'contains' | 'empty' | 'not_empty' | 'gt' | 'lt';
export type FilterKind = 'text' | 'number' | 'date' | 'select' | 'boolean' | 'multi' | 'ref' | 'presence';
export type DataToolsEntity = 'STUDENT' | 'GUARDIAN' | 'ENQUIRY';

export interface FieldOption {
  value: string;
  label: string;
  labelBn?: string | null;
}

export interface ToolField {
  id: string;
  source: 'standard' | 'custom';
  label: string;
  labelBn?: string | null;
  kind: FilterKind | null;
  ops: FilterOp[];
  options?: FieldOption[] | null;
  optionsFrom?: 'classes' | 'sections' | 'branches' | null;
  sortable?: boolean;
  bulkEditable?: boolean;
  nullable?: boolean;
  filterable?: boolean;
  importable?: boolean;
  type?: string;
  key?: string;
  required?: boolean;
}

export interface ImportTarget {
  id: string;
  label: string;
  labelBn?: string | null;
  required?: boolean;
  source: 'standard' | 'custom';
  type: string;
}

export interface FieldsResponse {
  entity: DataToolsEntity;
  standard: ToolField[];
  custom: ToolField[];
  canEdit: boolean;
  /** Only admins may share a view with the whole school. */
  canShare: boolean;
  canDelete: boolean;
  canImport: boolean;
  importTargets: ImportTarget[];
}

export interface FilterCondition {
  field: string;
  op: FilterOp;
  value?: string | number | boolean | string[];
}

export interface FilterSpec {
  match: 'all' | 'any';
  conditions: FilterCondition[];
}

export interface SortSpec {
  field: string;
  dir: 'asc' | 'desc';
}

export interface SavedView {
  id: string;
  entity: DataToolsEntity;
  name: string;
  filters: FilterSpec | null;
  columns: string[] | null;
  sort: SortSpec | null;
  isShared: boolean;
  mine: boolean;
  canManage: boolean;
}

export const EMPTY_SPEC: FilterSpec = { match: 'all', conditions: [] };

export const OP_LABELS: Record<FilterOp, string> = {
  is: 'is',
  is_not: 'is not',
  contains: 'contains',
  empty: 'is empty',
  not_empty: 'is not empty',
  gt: 'is greater than',
  lt: 'is less than',
};

/** Date fields read better as before/after. */
export function opLabel(op: FilterOp, kind: FilterKind | null): string {
  if (kind === 'date' && op === 'gt') return 'is after';
  if (kind === 'date' && op === 'lt') return 'is before';
  if (kind === 'multi' && op === 'is') return 'has any of';
  if (kind === 'multi' && op === 'is_not') return 'has none of';
  if (kind === 'select' && op === 'is') return 'is any of';
  if (kind === 'select' && op === 'is_not') return 'is none of';
  return OP_LABELS[op];
}

export const needsValue = (op: FilterOp) => op !== 'empty' && op !== 'not_empty';

/** A condition the server will accept (has a value when the operator needs one). */
export function isComplete(c: FilterCondition): boolean {
  if (!c.field || !c.op) return false;
  if (!needsValue(c.op)) return true;
  if (Array.isArray(c.value)) return c.value.length > 0;
  return c.value !== undefined && c.value !== null && String(c.value).trim() !== '';
}

export function completeSpec(spec: FilterSpec | null | undefined): FilterSpec {
  if (!spec) return EMPTY_SPEC;
  return { match: spec.match === 'any' ? 'any' : 'all', conditions: (spec.conditions ?? []).filter(isComplete) };
}

/** Query params for a list GET: ?filters=&sortBy=&sortDir= (omitted when empty). */
export function listParams(spec: FilterSpec | null | undefined, sort: SortSpec | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const clean = completeSpec(spec);
  if (clean.conditions.length) out.filters = JSON.stringify(clean);
  if (sort?.field) {
    out.sortBy = sort.field;
    out.sortDir = sort.dir;
  }
  return out;
}

export function sameSpec(a: FilterSpec | null | undefined, b: FilterSpec | null | undefined): boolean {
  return JSON.stringify(completeSpec(a)) === JSON.stringify(completeSpec(b));
}

export function fieldLabel(f: Pick<ToolField, 'label' | 'labelBn'>, lang: string): string {
  return lang === 'bn' && f.labelBn ? f.labelBn : f.label;
}

export function optionLabel(o: FieldOption, lang: string): string {
  return lang === 'bn' && o.labelBn ? o.labelBn : o.label;
}

/** Default operator for a newly picked field. */
export function defaultOp(f: ToolField): FilterOp {
  return f.ops[0] ?? 'is';
}

/** Short text for a filter chip, e.g. "Status is any of Active, Inactive". */
export function describeCondition(c: FilterCondition, f: ToolField | undefined, lang: string, t: (s: string) => string): string {
  if (!f) return c.field;
  const name = fieldLabel(f, lang);
  const op = t(opLabel(c.op, f.kind));
  if (!needsValue(c.op)) return `${name} ${op}`;
  const values = Array.isArray(c.value) ? c.value : [c.value];
  const shown = values.map((v) => {
    const opt = f.options?.find((o) => o.value === String(v));
    if (opt) return optionLabel(opt, lang);
    if (typeof v === 'boolean') return t(v ? 'Yes' : 'No');
    return String(v ?? '');
  });
  return `${name} ${op} ${shown.join(', ')}`;
}

// ── import ───────────────────────────────────────────────────────────────────

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9ঀ-৿]/g, '');

/** Client-side guess (the server offers the same via /import/suggest). */
export function guessMapping(headers: string[], targets: ImportTarget[]): Record<string, string> {
  const index = new Map<string, string>();
  for (const tg of targets) {
    for (const n of [tg.id, tg.id.replace(/^cf\./, ''), tg.label, tg.labelBn ?? '']) {
      const k = squash(n);
      if (k && !index.has(k)) index.set(k, tg.id);
    }
  }
  const out: Record<string, string> = {};
  const used = new Set<string>();
  for (const h of headers) {
    const id = index.get(squash(h));
    if (id && !used.has(id)) {
      out[h] = id;
      used.add(id);
    }
  }
  return out;
}

export function missingRequired(mapping: Record<string, string>, targets: ImportTarget[]): ImportTarget[] {
  const mapped = new Set(Object.values(mapping).filter(Boolean));
  return targets.filter((tg) => tg.source === 'standard' && tg.required && !mapped.has(tg.id));
}

/** A target may be mapped from one column only. */
export function duplicateTargets(mapping: Record<string, string>): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const v of Object.values(mapping)) {
    if (!v) continue;
    if (seen.has(v)) dup.add(v);
    seen.add(v);
  }
  return [...dup];
}
