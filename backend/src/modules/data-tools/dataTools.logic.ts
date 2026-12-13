import { Prisma } from '@prisma/client';
import type { StandardField } from './dataTools.fields';

// =============================================================================
// Track G data tools — pure filter logic (no DB, no Express).
//
// A filter is { match: 'all' | 'any', conditions: [{ field, op, value }] }.
// Standard fields compile to a Prisma `where`; custom properties (`cf.<key>`)
// compile to a JSONB SQL condition on t."customFields" (alias t). Values are
// always bound parameters, never spliced into SQL text.
// =============================================================================

export const FILTER_OPS = ['is', 'is_not', 'contains', 'empty', 'not_empty', 'gt', 'lt'] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

/** How a field filters: standard field types plus property-only kinds. */
export type FilterKind = 'text' | 'number' | 'date' | 'select' | 'boolean' | 'multi' | 'ref' | 'presence';

export const OPS_BY_KIND: Record<FilterKind, readonly FilterOp[]> = {
  text: ['is', 'is_not', 'contains', 'empty', 'not_empty'],
  number: ['is', 'is_not', 'gt', 'lt', 'empty', 'not_empty'],
  date: ['is', 'is_not', 'gt', 'lt', 'empty', 'not_empty'],
  select: ['is', 'is_not', 'empty', 'not_empty'],
  multi: ['is', 'is_not', 'empty', 'not_empty'],
  boolean: ['is'],
  ref: ['is', 'contains', 'empty', 'not_empty'],
  presence: ['empty', 'not_empty'],
};

/** Property type → filter kind; null = not filterable (formula is computed on read). */
export function kindOfPropertyType(type: string): FilterKind | null {
  switch (type) {
    case 'text':
    case 'textarea':
    case 'phone':
    case 'email':
    case 'url':
    case 'autoId':
      return 'text';
    case 'number':
    case 'currency':
    case 'percent':
      return 'number';
    case 'date':
    case 'datetime':
      return 'date';
    case 'select':
    case 'radio':
      return 'select';
    case 'multiselect':
      return 'multi';
    case 'boolean':
      return 'boolean';
    case 'user':
    case 'record':
      return 'ref';
    case 'file':
    case 'image':
      return 'presence';
    default:
      return null;
  }
}

export interface FilterCondition {
  field: string;
  op: FilterOp;
  value?: unknown;
}

export interface FilterSpec {
  match: 'all' | 'any';
  conditions: FilterCondition[];
}

/** A field a filter may name: a standard column or a custom property. */
export type FilterField =
  | { id: string; source: 'standard'; kind: FilterKind; std: StandardField }
  | { id: string; source: 'custom'; kind: FilterKind; key: string; label: string };

export interface FilterIssue {
  index: number;
  message: string;
}

export const MAX_CONDITIONS = 20;
export const CUSTOM_PREFIX = 'cf.';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Accepts a JSON string, an array of conditions or a spec; anything else ⇒ empty spec. */
export function parseFilterParam(raw: unknown): FilterSpec {
  let v: unknown = raw;
  if (typeof v === 'string') {
    if (!v.trim()) return { match: 'all', conditions: [] };
    try {
      v = JSON.parse(v);
    } catch {
      return { match: 'all', conditions: [{ field: '', op: 'is' }] }; // fails validation with a clear message
    }
  }
  if (Array.isArray(v)) return { match: 'all', conditions: v as FilterCondition[] };
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return {
      match: o.match === 'any' ? 'any' : 'all',
      conditions: Array.isArray(o.conditions) ? (o.conditions as FilterCondition[]) : [],
    };
  }
  return { match: 'all', conditions: [] };
}

function normalizeValue(kind: FilterKind, op: FilterOp, value: unknown): { value?: unknown; error?: string } {
  if (op === 'empty' || op === 'not_empty') return { value: undefined };
  switch (kind) {
    case 'text':
    case 'ref': {
      const s = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
      if (!s) return { error: 'Enter a value' };
      if (s.length > 200) return { error: 'Value is too long' };
      return { value: s };
    }
    case 'number': {
      const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
      if (!Number.isFinite(n)) return { error: 'Enter a number' };
      return { value: n };
    }
    case 'date': {
      const s = typeof value === 'string' ? value.trim().slice(0, 10) : '';
      if (!DATE_RE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) return { error: 'Enter a date (YYYY-MM-DD)' };
      return { value: s };
    }
    case 'select':
    case 'multi': {
      const list = (Array.isArray(value) ? value : [value]).filter((x) => typeof x === 'string' && x.trim()).map((x) => (x as string).trim());
      if (!list.length) return { error: 'Choose at least one option' };
      if (list.length > 50) return { error: 'Too many options' };
      return { value: [...new Set(list)] };
    }
    case 'boolean': {
      if (value === true || value === 'true') return { value: true };
      if (value === false || value === 'false') return { value: false };
      return { error: 'Choose yes or no' };
    }
    default:
      return { error: 'This field can only be filtered by empty / not empty' };
  }
}

/**
 * Checks every condition against the fields this viewer may filter by and
 * normalises its value. Unknown or hidden fields are issues (never silently
 * dropped: a saved view must not quietly show more rows than it says).
 */
export function validateFilters(spec: FilterSpec, fields: Map<string, FilterField>): { spec: FilterSpec; issues: FilterIssue[] } {
  const issues: FilterIssue[] = [];
  const out: FilterCondition[] = [];
  if (spec.conditions.length > MAX_CONDITIONS) issues.push({ index: MAX_CONDITIONS, message: `At most ${MAX_CONDITIONS} filters` });
  spec.conditions.slice(0, MAX_CONDITIONS).forEach((c, index) => {
    const field = c && typeof c.field === 'string' ? fields.get(c.field) : undefined;
    if (!field) {
      issues.push({ index, message: `Unknown field "${String(c?.field ?? '')}"` });
      return;
    }
    if (!OPS_BY_KIND[field.kind].includes(c.op)) {
      issues.push({ index, message: `"${String(c.op)}" can't be used with this field` });
      return;
    }
    const { value, error } = normalizeValue(field.kind, c.op, c.value);
    if (error) {
      issues.push({ index, message: error });
      return;
    }
    out.push(value === undefined ? { field: field.id, op: c.op } : { field: field.id, op: c.op, value });
  });
  return { spec: { match: spec.match === 'any' ? 'any' : 'all', conditions: out }, issues };
}

// ── standard fields → Prisma where ─────────────────────────────────────────

type Where = Record<string, unknown>;

const dayStart = (d: string) => new Date(`${d}T00:00:00.000Z`);
const nextDay = (d: string) => new Date(dayStart(d).getTime() + 86_400_000);

export function standardWhere(f: StandardField, c: FilterCondition): Where {
  const col = f.column;
  const ci = f.isEnum ? {} : { mode: 'insensitive' as const };
  const orNull = (w: Where): Where => (f.nullable ? { OR: [{ [col]: null }, w] } : w);
  if (c.op === 'empty') {
    if (f.type === 'text') return f.nullable ? { OR: [{ [col]: null }, { [col]: '' }] } : { [col]: '' };
    return f.nullable ? { [col]: null } : { id: '__never__' };
  }
  if (c.op === 'not_empty') {
    if (f.type === 'text') return f.nullable ? { AND: [{ NOT: { [col]: null } }, { NOT: { [col]: '' } }] } : { NOT: { [col]: '' } };
    return f.nullable ? { NOT: { [col]: null } } : {};
  }
  switch (f.type) {
    case 'text':
      if (c.op === 'contains') return { [col]: { contains: c.value as string, ...ci } };
      if (c.op === 'is') return { [col]: { equals: c.value as string, ...ci } };
      return orNull({ NOT: { [col]: { equals: c.value as string, ...ci } } });
    case 'select':
      if (c.op === 'is') return { [col]: { in: c.value as string[] } };
      return orNull({ [col]: { notIn: c.value as string[] } });
    case 'number':
      if (c.op === 'gt') return { [col]: { gt: c.value } };
      if (c.op === 'lt') return { [col]: { lt: c.value } };
      if (c.op === 'is') return { [col]: c.value };
      return orNull({ NOT: { [col]: c.value } });
    case 'date': {
      const d = c.value as string;
      if (c.op === 'gt') return { [col]: { gte: nextDay(d) } };
      if (c.op === 'lt') return { [col]: { lt: dayStart(d) } };
      const sameDay = { [col]: { gte: dayStart(d), lt: nextDay(d) } };
      return c.op === 'is' ? sameDay : orNull({ NOT: sameDay });
    }
    case 'boolean':
      return { [col]: c.value === true };
    default:
      return {};
  }
}

// ── custom properties → JSONB SQL on t."customFields" ─────────────────────

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export function customSql(key: string, kind: FilterKind, c: FilterCondition): Prisma.Sql {
  const j = Prisma.sql`(t."customFields" -> ${key})`;
  const txt = Prisma.sql`(t."customFields" ->> ${key})`;
  const blank = Prisma.sql`(${j} IS NULL OR ${j} IN ('null'::jsonb, '""'::jsonb, '[]'::jsonb))`;
  if (c.op === 'empty') return blank;
  if (c.op === 'not_empty') return Prisma.sql`NOT ${blank}`;
  const not = (s: Prisma.Sql) => Prisma.sql`(${blank} OR NOT ${s})`;
  switch (kind) {
    case 'text': {
      const v = c.value as string;
      if (c.op === 'contains') return Prisma.sql`${txt} ILIKE ${`%${likeEscape(v)}%`}`;
      const eq = Prisma.sql`lower(${txt}) = lower(${v})`;
      return c.op === 'is' ? eq : not(eq);
    }
    case 'number': {
      const isNum = Prisma.sql`jsonb_typeof(${j}) = 'number'`;
      const num = Prisma.sql`(CASE WHEN jsonb_typeof(${j}) = 'number' THEN ${txt}::numeric END)`;
      const v = c.value as number;
      if (c.op === 'gt') return Prisma.sql`(${isNum} AND ${num} > ${v})`;
      if (c.op === 'lt') return Prisma.sql`(${isNum} AND ${num} < ${v})`;
      const eq = Prisma.sql`(${isNum} AND ${num} = ${v})`;
      return c.op === 'is' ? eq : not(eq);
    }
    case 'date': {
      // Stored as YYYY-MM-DD (date) or ISO (datetime): compare the day part as text.
      const day = Prisma.sql`left(${txt}, 10)`;
      const v = c.value as string;
      if (c.op === 'gt') return Prisma.sql`(jsonb_typeof(${j}) = 'string' AND ${day} > ${v})`;
      if (c.op === 'lt') return Prisma.sql`(jsonb_typeof(${j}) = 'string' AND ${day} < ${v})`;
      const eq = Prisma.sql`(jsonb_typeof(${j}) = 'string' AND ${day} = ${v})`;
      return c.op === 'is' ? eq : not(eq);
    }
    case 'select': {
      const eq = Prisma.sql`${txt} IN (${Prisma.join(c.value as string[])})`;
      return c.op === 'is' ? eq : not(eq);
    }
    case 'multi': {
      const any = Prisma.sql`(jsonb_typeof(${j}) = 'array' AND ${j} ?| ARRAY[${Prisma.join(c.value as string[])}]::text[])`;
      return c.op === 'is' ? any : not(any);
    }
    case 'boolean':
      return c.value === true ? Prisma.sql`${j} = 'true'::jsonb` : Prisma.sql`(${j} IS NULL OR ${j} <> 'true'::jsonb)`;
    case 'ref': {
      const v = c.value as string;
      if (c.op === 'contains') return Prisma.sql`(${j} ->> 'label') ILIKE ${`%${likeEscape(v)}%`}`;
      return Prisma.sql`(${j} ->> 'id') = ${v}`;
    }
    default:
      return Prisma.sql`FALSE`;
  }
}

// ── sort ────────────────────────────────────────────────────────────────────

export interface SortSpec {
  field: string;
  dir: 'asc' | 'desc';
}

export function parseSort(field: unknown, dir: unknown, fields: StandardField[]): SortSpec | null {
  if (typeof field !== 'string' || !field) return null;
  const f = fields.find((x) => x.key === field && x.sortable);
  if (!f) return null;
  return { field: f.column, dir: dir === 'asc' ? 'asc' : 'desc' };
}

// ── bulk edit value of a standard field ────────────────────────────────────

export function coerceStandardValue(f: StandardField, raw: unknown): { value?: unknown; error?: string } {
  const blank = raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '');
  if (blank) return f.nullable ? { value: null } : { error: `${f.label} can't be empty` };
  switch (f.type) {
    case 'text': {
      const s = String(raw).trim();
      if (s.length > 200) return { error: `${f.label} is too long` };
      return { value: s };
    }
    case 'select': {
      const s = String(raw).trim();
      if (f.options && !f.options.some((o) => o.value === s)) return { error: `${f.label}: "${s}" is not an option` };
      return { value: s };
    }
    case 'date': {
      const s = String(raw).trim().slice(0, 10);
      if (!DATE_RE.test(s)) return { error: `${f.label}: enter a date (YYYY-MM-DD)` };
      return { value: dayStart(s) };
    }
    case 'number': {
      const n = Number(raw);
      return Number.isFinite(n) ? { value: n } : { error: `${f.label}: enter a number` };
    }
    case 'boolean':
      return { value: raw === true || raw === 'true' };
    default:
      return { error: 'Unsupported field' };
  }
}

// ── import: header → field mapping ─────────────────────────────────────────

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9ঀ-৿]/g, '');

/**
 * Suggests a target for each CSV header by matching the field key or the
 * English/Bangla label, ignoring case, spaces and punctuation.
 */
export function guessMapping(headers: string[], targets: { id: string; label: string; labelBn?: string | null; aliases?: string[] }[]): Record<string, string> {
  const index = new Map<string, string>();
  for (const t of targets) {
    for (const name of [t.id, t.id.replace(CUSTOM_PREFIX, ''), t.label, t.labelBn ?? '', ...(t.aliases ?? [])]) {
      const k = squash(name);
      if (k && !index.has(k)) index.set(k, t.id);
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

/** Applies a mapping to one raw row: { target: value } with blank cells dropped. */
export function mapRow(raw: Record<string, unknown>, mapping: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [header, target] of Object.entries(mapping)) {
    if (!target) continue;
    const v = raw[header];
    if (v === null || v === undefined) continue;
    const s = typeof v === 'string' ? v.trim() : v;
    if (s === '') continue;
    out[target] = s;
  }
  return out;
}
