import { ForbiddenError, ValidationError } from '../../../utils/AppError';
import { hasRight, type Rights } from '../../permissions/permissions.catalog';
import { csvCell, type CsvCell } from '../analytics.logic';
import { BuilderConfigDto, type BuilderConfigDtoType } from './builder.dto';
import { SOURCES, isSourceKey, type ColumnDef, type ColumnType, type SourceDef, type SourceKey } from './sources';

// =============================================================================
// Report builder — pure logic (no Prisma client, no Express).
//
//   validateConfig  untrusted config → ResolvedConfig. 422 for anything not
//                   on the whitelist (source, column, operator, value), 403
//                   when the caller lacks the source's T6 view right.
//   buildWhere / buildSelect / buildOrderBy
//                   Prisma args built ONLY from whitelisted paths; the
//                   school scope is always the first AND condition.
//   flattenRow / groupRows / finalizeRows / toBuilderCsv
//                   shaping the result, group-by maths, row cap, CSV.
// =============================================================================

export type FilterOp = 'eq' | 'contains' | 'in' | 'between' | 'empty' | 'not_empty';
export type Cell = string | number | boolean | null;
export type FlatRow = Record<string, Cell>;

/** Who is asking: role plus T6 effective rights (ADMIN/SUPER_ADMIN are not governed). */
export interface Viewer {
  role: string;
  governed: boolean;
  rights?: Rights;
}

export interface ResolvedFilter {
  column: string;
  op: FilterOp;
  /** Normalised: string/number/boolean for eq, list for in, [from|null, to|null] for between. */
  value?: Cell | Cell[];
}

export interface ResolvedConfig {
  source: SourceKey;
  columns: string[];
  filters: ResolvedFilter[];
  sort?: { column: string; dir: 'asc' | 'desc' };
  groupBy?: { column: string; agg: 'count' | 'sum' | 'avg'; aggColumn?: string };
  /** Every column the caller may use in this source (built-in + custom). */
  columnDefs: Record<string, ColumnDef>;
  def: SourceDef;
}

const ALL_POWERFUL = new Set(['ADMIN', 'SUPER_ADMIN']);
const NON_STAFF = new Set(['STUDENT', 'GUARDIAN']);

/** May the viewer use `feature.action`? ADMIN always; students/guardians never; staff per grid. */
export function viewerHas(viewer: Viewer, feature: string, action: string): boolean {
  if (ALL_POWERFUL.has(viewer.role)) return true;
  if (NON_STAFF.has(viewer.role)) return false;
  if (!viewer.governed) return false;
  return hasRight(viewer.rights, feature, action);
}

export function canUseSource(viewer: Viewer, source: SourceKey): boolean {
  return viewerHas(viewer, SOURCES[source].permission, 'view');
}

/** Built-in columns the viewer may see, plus the given custom ones. */
export function visibleColumns(source: SourceKey, viewer: Viewer, custom: Record<string, ColumnDef> = {}): Record<string, ColumnDef> {
  const out: Record<string, ColumnDef> = Object.create(null);
  for (const [k, col] of Object.entries(SOURCES[source].columns)) {
    if (col.permission && !viewerHas(viewer, col.permission.feature, col.permission.action)) continue;
    out[k] = col;
  }
  for (const [k, col] of Object.entries(custom)) {
    if (k.startsWith('cf.')) out[k] = col;
  }
  return out;
}

/** Operators per column type. Custom (JSON) columns: equality and text search only. */
export function allowedOps(col: ColumnDef): FilterOp[] {
  if (col.jsonKey) return col.type === 'text' ? ['eq', 'contains', 'in'] : col.type === 'bool' ? ['eq'] : ['eq', 'in'];
  const byType: Record<ColumnType, FilterOp[]> = {
    text: ['eq', 'contains', 'in', 'empty', 'not_empty'],
    number: ['eq', 'in', 'between', 'empty', 'not_empty'],
    date: ['eq', 'between', 'empty', 'not_empty'],
    enum: ['eq', 'in', 'empty', 'not_empty'],
    bool: ['eq'],
  };
  return byType[col.type];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const bad = (msg: string) => new ValidationError(msg);

function scalarFor(col: ColumnDef, name: string, v: unknown): Cell {
  switch (col.type) {
    case 'number': {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (!Number.isFinite(n)) throw bad(`"${name}" needs a number`);
      return n;
    }
    case 'date': {
      if (typeof v !== 'string' || !DATE_RE.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) throw bad(`"${name}" needs a date (YYYY-MM-DD)`);
      return v;
    }
    case 'bool':
      if (typeof v !== 'boolean') throw bad(`"${name}" needs true or false`);
      return v;
    case 'enum':
      if (typeof v !== 'string' || (col.options && !col.options.includes(v))) throw bad(`"${name}" has no value "${String(v)}"`);
      return v;
    default:
      if (typeof v !== 'string' || v.length === 0) throw bad(`"${name}" needs some text`);
      return v;
  }
}

function canBeEmpty(def: SourceDef, col: ColumnDef): boolean {
  return emptyConditions(def, col).length > 0;
}

function resolveFilter(def: SourceDef, cols: Record<string, ColumnDef>, f: BuilderConfigDtoType['filters'][number]): ResolvedFilter {
  const col = cols[f.column];
  if (!col) throw bad(`Unknown column "${f.column}"`);
  if (!allowedOps(col).includes(f.op)) throw bad(`"${col.label}" cannot be filtered with "${f.op}"`);
  switch (f.op) {
    case 'empty':
    case 'not_empty':
      if (!canBeEmpty(def, col)) throw bad(`"${col.label}" is never empty`);
      return { column: f.column, op: f.op };
    case 'contains':
      if (typeof f.value !== 'string' || f.value.trim() === '') throw bad(`"${col.label}" needs some text to search for`);
      return { column: f.column, op: f.op, value: f.value.trim() };
    case 'in': {
      if (!Array.isArray(f.value) || f.value.length === 0) throw bad(`"${col.label}" needs a list of values`);
      return { column: f.column, op: f.op, value: f.value.map((v) => scalarFor(col, col.label, v)) };
    }
    case 'between': {
      if (!Array.isArray(f.value) || f.value.length !== 2) throw bad(`"${col.label}" needs a from and a to value`);
      const [from, to] = f.value.map((v) => (v === null || v === '' ? null : scalarFor(col, col.label, v)));
      if (from === null && to === null) throw bad(`"${col.label}" needs a from or a to value`);
      return { column: f.column, op: f.op, value: [from, to] };
    }
    default:
      if (Array.isArray(f.value) || f.value === undefined) throw bad(`"${col.label}" needs one value`);
      return { column: f.column, op: 'eq', value: scalarFor(col, col.label, f.value) };
  }
}

/**
 * Validates an untrusted builder config against the whitelist.
 * Order matters: the source permission (403) is checked before any column,
 * so a caller without access learns nothing about the source's columns.
 */
export function validateConfig(raw: unknown, viewer: Viewer, customColumns: Record<string, ColumnDef> = {}): ResolvedConfig {
  const parsed = BuilderConfigDto.safeParse(raw);
  if (!parsed.success) throw bad(parsed.error.issues.map((i) => `${i.path.join('.') || 'config'}: ${i.message}`).join('; '));
  const cfg = parsed.data;
  if (!isSourceKey(cfg.source)) throw bad(`Unknown report source "${cfg.source}"`);
  const source = cfg.source;
  if (!canUseSource(viewer, source)) throw new ForbiddenError('You do not have access to this report source');

  const def = SOURCES[source];
  const cols = visibleColumns(source, viewer, customColumns);
  const known = (k: string) => Object.prototype.hasOwnProperty.call(cols, k);

  const seen = new Set<string>();
  for (const k of cfg.columns) {
    if (!known(k)) throw bad(`Unknown column "${k}"`);
    if (seen.has(k)) throw bad(`Column "${k}" is listed twice`);
    seen.add(k);
  }
  const filters = cfg.filters.map((f) => {
    if (!known(f.column)) throw bad(`Unknown column "${f.column}"`);
    return resolveFilter(def, cols, f);
  });

  let sort: ResolvedConfig['sort'];
  if (cfg.sort) {
    if (!known(cfg.sort.column)) throw bad(`Unknown column "${cfg.sort.column}"`);
    if (cols[cfg.sort.column].sortable === false || cols[cfg.sort.column].jsonKey) throw bad(`"${cols[cfg.sort.column].label}" cannot be sorted`);
    sort = { column: cfg.sort.column, dir: cfg.sort.dir };
  }

  let groupBy: ResolvedConfig['groupBy'];
  if (cfg.groupBy) {
    if (!known(cfg.groupBy.column)) throw bad(`Unknown column "${cfg.groupBy.column}"`);
    const agg = cfg.groupBy.agg;
    if (agg === 'count') {
      groupBy = { column: cfg.groupBy.column, agg };
    } else {
      const a = cfg.groupBy.aggColumn;
      if (!a) throw bad(`Choose a number column to ${agg === 'sum' ? 'add up' : 'average'}`);
      if (!known(a)) throw bad(`Unknown column "${a}"`);
      if (cols[a].type !== 'number') throw bad(`"${cols[a].label}" is not a number column`);
      groupBy = { column: cfg.groupBy.column, agg, aggColumn: a };
    }
  }

  return { source, columns: cfg.columns, filters, sort, groupBy, columnDefs: cols, def };
}

// ── Prisma args ─────────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;

/** nest('a.b.c', v) → { a: { b: { c: v } } } */
export function nest(path: string, leaf: unknown): Obj {
  const parts = path.split('.');
  let out: unknown = leaf;
  for (let i = parts.length - 1; i >= 0; i -= 1) out = { [parts[i]]: out };
  return out as Obj;
}

const DAY_MS = 86_400_000;
const dayStart = (d: string) => new Date(`${d}T00:00:00.000Z`);
const nextDay = (d: string) => new Date(dayStart(d).getTime() + DAY_MS);

/** The conditions that mean "no value" for a column (OR-ed); [] = never empty. */
function emptyConditions(def: SourceDef, col: ColumnDef): Obj[] {
  if (col.jsonKey) return [];
  const out: Obj[] = [];
  if (col.nullable) out.push(nest(col.path, null));
  if (col.type === 'text') out.push(nest(col.path, ''));
  for (const rel of def.optionalRelations ?? []) {
    if (col.path.startsWith(`${rel}.`)) out.push(nest(rel, { is: null }));
  }
  return out;
}

function jsonCondition(col: ColumnDef, f: ResolvedFilter): Obj {
  const key = col.jsonKey as string;
  const at = (cond: Obj) => nest(col.path, { path: [key], ...cond });
  if (f.op === 'contains') return at({ string_contains: f.value as string });
  if (f.op === 'in') return { OR: (f.value as Cell[]).map((v) => at({ equals: v })) };
  return at({ equals: f.value as Cell });
}

function filterCondition(def: SourceDef, col: ColumnDef, f: ResolvedFilter): Obj {
  if (col.jsonKey) return jsonCondition(col, f);
  switch (f.op) {
    case 'empty':
      return { OR: emptyConditions(def, col) };
    case 'not_empty':
      return { NOT: { OR: emptyConditions(def, col) } };
    case 'contains':
      return nest(col.path, { contains: f.value as string, mode: 'insensitive' });
    case 'in':
      return nest(col.path, { in: f.value as Cell[] });
    case 'between': {
      const [from, to] = f.value as [Cell, Cell];
      const range: Obj = {};
      if (col.type === 'date') {
        if (from !== null) range.gte = dayStart(from as string);
        if (to !== null) range.lt = nextDay(to as string);
      } else {
        if (from !== null) range.gte = from;
        if (to !== null) range.lte = to;
      }
      return nest(col.path, range);
    }
    default:
      if (col.type === 'date') return nest(col.path, { gte: dayStart(f.value as string), lt: nextDay(f.value as string) });
      if (col.type === 'text') return nest(col.path, { equals: f.value as string, mode: 'insensitive' });
      return nest(col.path, f.value);
  }
}

/** Where clause: the school scope first, then each filter. */
export function buildWhere(cfg: ResolvedConfig, institutionId: string): Obj {
  if (!institutionId) throw new ForbiddenError('No school selected');
  return { AND: [cfg.def.scope(institutionId), ...cfg.filters.map((f) => filterCondition(cfg.def, cfg.columnDefs[f.column], f))] };
}

/** The columns a run must read: shown ones, plus group-by and aggregate ones. */
export function neededColumns(cfg: ResolvedConfig): string[] {
  const set = new Set(cfg.columns);
  if (cfg.groupBy) {
    set.add(cfg.groupBy.column);
    if (cfg.groupBy.aggColumn) set.add(cfg.groupBy.aggColumn);
  }
  return [...set];
}

/** Nested Prisma select for the needed columns (relations via `select`). */
export function buildSelect(cfg: ResolvedConfig): Obj {
  const root: Obj = { id: true };
  for (const k of neededColumns(cfg)) {
    const parts = cfg.columnDefs[k].path.split('.');
    let node = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const existing = node[parts[i]] as { select: Obj } | undefined;
      const rel = existing && typeof existing === 'object' ? existing : { select: {} };
      node[parts[i]] = rel;
      node = rel.select;
    }
    node[parts[parts.length - 1]] = true;
  }
  return root;
}

export function buildOrderBy(cfg: ResolvedConfig): Obj[] {
  const first = cfg.sort ? nest(cfg.columnDefs[cfg.sort.column].path, cfg.sort.dir) : cfg.def.defaultOrder;
  return [first, { id: 'asc' }];
}

// ── Result shaping ──────────────────────────────────────────────────────────

function readPath(row: unknown, path: string): unknown {
  let cur: unknown = row;
  for (const p of path.split('.')) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return null;
    cur = (cur as Obj)[p];
  }
  return cur;
}

function toCell(v: unknown, type: ColumnType): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (Array.isArray(v)) return v.map((x) => String(x)).join(', ');
  if (type === 'number') {
    const n = typeof v === 'number' ? v : Number(String(v));
    return Number.isFinite(n) ? n : null;
  }
  if (type === 'bool') return typeof v === 'boolean' ? v : String(v) === 'true';
  if (type === 'date' && typeof v === 'string') return v.slice(0, 10);
  if (typeof v === 'object') return JSON.stringify(v);
  return v as Cell;
}

/** One Prisma row → { columnKey: cell } for the needed columns. */
export function flattenRow(cfg: ResolvedConfig, row: unknown): FlatRow {
  const out: FlatRow = {};
  for (const k of neededColumns(cfg)) {
    const col = cfg.columnDefs[k];
    let v = readPath(row, col.path);
    if (col.jsonKey) v = v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj)[col.jsonKey] : null;
    out[k] = toCell(v, col.type);
  }
  return out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Group rows by one column: count, sum or average of a number column. Biggest first. */
export function groupRows(rows: FlatRow[], g: { column: string; agg: 'count' | 'sum' | 'avg'; aggColumn?: string }): FlatRow[] {
  const groups = new Map<string, { key: Cell; count: number; sum: number; n: number }>();
  for (const r of rows) {
    const key = r[g.column] ?? null;
    const id = key === null ? '\u0000null' : `${typeof key}:${String(key)}`;
    const e = groups.get(id) ?? { key, count: 0, sum: 0, n: 0 };
    e.count += 1;
    if (g.aggColumn) {
      const v = r[g.aggColumn];
      if (typeof v === 'number' && Number.isFinite(v)) {
        e.sum += v;
        e.n += 1;
      }
    }
    groups.set(id, e);
  }
  const out = [...groups.values()].map((e) => ({
    [g.column]: e.key,
    value: g.agg === 'count' ? e.count : g.agg === 'sum' ? round2(e.sum) : e.n ? round2(e.sum / e.n) : null,
  })) as FlatRow[];
  return out.sort((a, b) => {
    const d = ((b.value as number) ?? -Infinity) - ((a.value as number) ?? -Infinity);
    if (d !== 0) return d;
    if (a[g.column] === null) return 1;
    if (b[g.column] === null) return -1;
    return 0; // stable: ties keep the order the rows came in (the report's sort)
  });
}

/** Row cap: at most `limit` rows, `truncated` when more matched. */
export function finalizeRows<T>(rows: T[], total: number, limit: number): { rows: T[]; total: number; truncated: boolean } {
  return { rows: rows.slice(0, limit), total, truncated: total > limit };
}

export interface OutColumn {
  key: string;
  label: string;
  labelBn?: string;
  type?: ColumnType;
}

/** Result columns: the picked ones, or [group column, aggregate] when grouped. */
export function outputColumns(cfg: ResolvedConfig): OutColumn[] {
  const of = (k: string): OutColumn => ({ key: k, label: cfg.columnDefs[k].label, labelBn: cfg.columnDefs[k].labelBn, type: cfg.columnDefs[k].type });
  if (!cfg.groupBy) return cfg.columns.map(of);
  const g = cfg.groupBy;
  const agg = g.aggColumn ? cfg.columnDefs[g.aggColumn] : null;
  const label = g.agg === 'count' ? 'Count' : g.agg === 'sum' ? `Total ${agg?.label ?? ''}`.trim() : `Average ${agg?.label ?? ''}`.trim();
  const labelBn = g.agg === 'count' ? 'সংখ্যা' : g.agg === 'sum' ? `মোট ${agg?.labelBn ?? ''}`.trim() : `গড় ${agg?.labelBn ?? ''}`.trim();
  return [of(g.column), { key: 'value', label, labelBn, type: 'number' }];
}

/** CSV with the shared formula-injection guard (csvCell prefixes = + - @ with '). */
export function toBuilderCsv(columns: { key: string; label: string }[], rows: FlatRow[]): string {
  const lines = [columns.map((c) => csvCell(c.label)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c.key] as CsvCell)).join(','));
  return lines.join('\r\n');
}

/** Same guard for spreadsheet cells (xlsx): text that starts like a formula gets a leading apostrophe. */
export function safeSheetText(v: Cell): Cell {
  return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}
