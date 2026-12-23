import ExcelJS from 'exceljs';
import { prisma } from '../../../config/prisma';
import { ForbiddenError, ValidationError } from '../../../utils/AppError';
import { logger } from '../../../utils/logger';
import { canViewProperty, optionsOf, type PropertyDef } from '../../custom-fields/properties.logic';
import { loadDefinitions } from '../../custom-fields/properties.service';
import { BOM } from '../analytics.logic';
import type { Requester } from '../analytics.scope';
import * as views from '../savedViews.service';
import { customKeysFor, viewerFor } from './builder.access';
import { isModuleEnabled } from '../../institution/modules.service';
import { runWithContext } from '../../../config/requestContext';
import {
  allowedOps,
  buildOrderBy,
  buildSelect,
  buildWhere,
  canUseSource,
  finalizeRows,
  flattenRow,
  groupRows,
  outputColumns,
  safeSheetText,
  toBuilderCsv,
  validateConfig,
  viewerHas,
  type FlatRow,
  type OutColumn,
  type ResolvedConfig,
  type Viewer,
} from './builder.logic';
import type { SavedReportCreateDtoType, SavedReportUpdateDtoType } from './builder.dto';
import { SOURCES, SOURCE_KEYS, customFieldColumnType, customKeyOf, isSourceKey, sourceOfCustomKey, type ColumnDef, type SourceKey } from './sources';

// =============================================================================
// Report builder service. Every query: the whitelisted source's school scope
// (buildWhere) + the Prisma branch-scope layer for branch-limited staff (the
// request context; the schedule runner opens one with the owner's branches).
// =============================================================================

export const PREVIEW_LIMIT = 100;
export const MAX_EXPORT_ROWS = 50_000;

export interface ReportResult {
  columns: OutColumn[];
  rows: FlatRow[];
  /** Matching rows (or groups when grouped). */
  total: number;
  /** More rows (or groups) matched than were returned. */
  truncated: boolean;
  /** Grouped only: the totals cover the first MAX_EXPORT_ROWS rows only. */
  partial?: boolean;
}

/** T17 properties of the source's object that the viewer may see, as `cf.<key>` columns. */
export async function customColumns(institutionId: string, source: SourceKey, viewer: Viewer): Promise<Record<string, ColumnDef>> {
  const def = SOURCES[source];
  if (!def.customFieldObject || !def.customFieldPath) return {};
  const defs = await loadDefinitions(institutionId, def.customFieldObject);
  const out: Record<string, ColumnDef> = {};
  for (const d of defs) {
    if (d.archivedAt) continue;
    if (!canViewProperty(d as unknown as PropertyDef, viewer.role)) continue;
    const type = customFieldColumnType(d.type);
    if (!type) continue;
    out[`cf.${d.key}`] = {
      label: d.label,
      labelBn: d.labelBn || d.label,
      type,
      path: def.customFieldPath,
      jsonKey: d.key,
      sortable: false,
      ...(type === 'enum' ? { options: optionsOf(d as unknown as PropertyDef).map((o) => o.value) } : {}),
    };
  }
  return out;
}

/** Validates an untrusted config for this viewer (custom columns of the school included). */
export async function resolveConfig(institutionId: string, viewer: Viewer, raw: unknown): Promise<ResolvedConfig> {
  const src = raw && typeof raw === 'object' ? (raw as { source?: unknown }).source : undefined;
  // Load properties only for a source the viewer may open; validateConfig reports the rest.
  const custom = isSourceKey(src) && canUseSource(viewer, src) ? await customColumns(institutionId, src, viewer) : {};
  return validateConfig(raw, viewer, custom);
}

/** Sources (with columns and operators) the viewer may use. */
export async function listSources(institutionId: string, viewer: Viewer) {
  const out = [];
  for (const key of SOURCE_KEYS) {
    if (!canUseSource(viewer, key)) continue;
    const resolved = validateConfig({ source: key, columns: [Object.keys(SOURCES[key].columns)[0]] }, viewer, await customColumns(institutionId, key, viewer));
    out.push({
      key,
      label: SOURCES[key].label,
      labelBn: SOURCES[key].labelBn,
      columns: Object.entries(resolved.columnDefs).map(([k, c]) => ({
        key: k,
        label: c.label,
        labelBn: c.labelBn,
        type: c.type,
        options: c.options ?? null,
        ops: allowedOps(c),
        sortable: c.sortable !== false && !c.jsonKey,
        custom: !!c.jsonKey,
      })),
    });
  }
  return out;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function delegateOf(cfg: ResolvedConfig): { count: (a: any) => Promise<number>; findMany: (a: any) => Promise<unknown[]> } {
  // cfg.def.model comes from SOURCES (never from the request).
  return (prisma as any)[cfg.def.model];
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Runs a validated config: at most `limit` rows (or groups). */
export async function runReport(institutionId: string, cfg: ResolvedConfig, opts: { limit: number }): Promise<ReportResult> {
  const limit = Math.max(1, Math.min(opts.limit, MAX_EXPORT_ROWS));
  const delegate = delegateOf(cfg);
  const where = buildWhere(cfg, institutionId);
  const select = buildSelect(cfg);
  const orderBy = buildOrderBy(cfg);
  const columns = outputColumns(cfg);

  if (!cfg.groupBy) {
    const [total, rows] = await Promise.all([delegate.count({ where }), delegate.findMany({ where, select, orderBy, take: limit })]);
    return { columns, ...finalizeRows(rows.map((r) => flattenRow(cfg, r)), total, limit) };
  }
  const [total, rows] = await Promise.all([delegate.count({ where }), delegate.findMany({ where, select, orderBy, take: MAX_EXPORT_ROWS })]);
  const groups = groupRows(
    rows.map((r) => flattenRow(cfg, r)),
    cfg.groupBy,
  );
  const result = finalizeRows(groups, groups.length, limit);
  return { columns, ...result, partial: total > MAX_EXPORT_ROWS };
}

export async function preview(institutionId: string, viewer: Viewer, raw: unknown): Promise<ReportResult> {
  const cfg = await resolveConfig(institutionId, viewer, raw);
  return runReport(institutionId, cfg, { limit: PREVIEW_LIMIT });
}

const headerOf = (c: OutColumn, lang: 'en' | 'bn') => (lang === 'bn' && c.labelBn ? c.labelBn : c.label);

export async function exportReport(institutionId: string, viewer: Viewer, raw: unknown, format: 'csv' | 'xlsx', lang: 'en' | 'bn' = 'en') {
  const cfg = await resolveConfig(institutionId, viewer, raw);
  const result = await runReport(institutionId, cfg, { limit: MAX_EXPORT_ROWS });
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `report-${cfg.source}-${stamp}.${format}`;
  const cols = result.columns.map((c) => ({ key: c.key, label: headerOf(c, lang) }));
  logger.info('Custom report exported', { institutionId, source: cfg.source, format, rows: result.rows.length, truncated: result.truncated });
  if (format === 'csv') {
    return { filename, contentType: 'text/csv; charset=utf-8', body: Buffer.from(`${BOM}${toBuilderCsv(cols, result.rows)}`, 'utf8'), truncated: result.truncated };
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(SOURCES[cfg.source].label.slice(0, 31));
  ws.columns = result.columns.map((c) => ({ header: headerOf(c, lang), key: c.key, width: Math.min(40, Math.max(12, headerOf(c, lang).length + 2)) }));
  ws.getRow(1).font = { bold: true };
  for (const r of result.rows) {
    const row: Record<string, unknown> = {};
    for (const c of result.columns) row[c.key] = safeSheetText(r[c.key] ?? null);
    ws.addRow(row);
  }
  const body = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    filename,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    body,
    truncated: result.truncated,
  };
}

// ── Saved custom reports (SavedReportView, reportKey custom:<source>) ───────

function configFromView(filters: unknown) {
  return filters && typeof filters === 'object' ? filters : {};
}

export async function listSaved(institutionId: string, requester: Requester, source?: string) {
  const keys = await customKeysFor(institutionId, requester);
  const items = await views.listCustomViews(institutionId, requester, keys, source);
  return items.map((v) => ({ ...v, source: sourceOfCustomKey(v.reportKey), config: configFromView(v.filters) }));
}

function assertCanShare(viewer: Viewer, isShared: boolean | undefined) {
  if (isShared && !viewerHas(viewer, 'reportBuilder', 'approve')) {
    throw new ForbiddenError('You may not share reports with the school');
  }
}

export async function createSaved(institutionId: string, requester: Requester, viewer: Viewer, data: SavedReportCreateDtoType) {
  const cfg = await resolveConfig(institutionId, viewer, data.config);
  assertCanShare(viewer, data.isShared);
  const v = await views.createCustomView(institutionId, requester, {
    name: data.name,
    reportKey: customKeyOf(cfg.source),
    filters: data.config,
    isShared: data.isShared,
  });
  return { ...v, source: cfg.source, config: data.config };
}

export async function updateSaved(institutionId: string, requester: Requester, viewer: Viewer, id: string, data: SavedReportUpdateDtoType) {
  const keys = await customKeysFor(institutionId, requester);
  const current = await views.findVisibleView(institutionId, requester, id, keys);
  if (!sourceOfCustomKey(current.reportKey)) throw new ValidationError('Not a custom report');
  if (data.config) {
    const cfg = await resolveConfig(institutionId, viewer, data.config);
    // Schedules were checked against the source's recipients: keep the source.
    if (customKeyOf(cfg.source) !== current.reportKey) throw new ValidationError('Save as a new report to change the source');
  }
  assertCanShare(viewer, data.isShared);
  const v = await views.updateCustomView(institutionId, requester, id, keys, {
    name: data.name,
    filters: data.config,
    isShared: data.isShared,
  });
  return { ...v, source: sourceOfCustomKey(v.reportKey), config: configFromView(v.filters) };
}

export async function deleteSaved(institutionId: string, requester: Requester, id: string) {
  const keys = await customKeysFor(institutionId, requester);
  const current = await views.findVisibleView(institutionId, requester, id, keys);
  if (!sourceOfCustomKey(current.reportKey)) throw new ValidationError('Not a custom report');
  await views.deleteView(institutionId, requester, id, keys);
}


// ── Scheduled runs (reportSchedule.runner.ts) ───────────────────────────────

/**
 * Renders a saved custom report as the schedule owner sees it today: module
 * on, reportBuilder.view, the source's right and the owner's branch limit
 * (opened as a request context so the Prisma branch-scope layer applies).
 * Throws a readable Error when the owner lost access.
 */
export async function renderCustomReportCsv(institutionId: string, owner: { id: string; role: string }, config: unknown) {
  if (!(await isModuleEnabled(institutionId, 'report_builder'))) throw new Error('The report builder is switched off for this school');
  const { viewer, access } = await viewerFor(owner.id, institutionId, owner.role);
  if (!viewerHas(viewer, 'reportBuilder', 'view')) throw new Error('The schedule owner no longer has access to the report builder');
  return runWithContext({ branchIds: access.branchIds }, async () => {
    let cfg: ResolvedConfig;
    try {
      cfg = await resolveConfig(institutionId, viewer, config);
    } catch (err) {
      throw new Error(`The saved report can no longer run: ${(err as Error).message}`);
    }
    const result = await runReport(institutionId, cfg, { limit: MAX_EXPORT_ROWS });
    const cols = result.columns.map((c) => ({ key: c.key, label: c.label }));
    return {
      csv: toBuilderCsv(cols, result.rows),
      rows: result.rows.length,
      rangeLabel: result.truncated ? `first ${MAX_EXPORT_ROWS.toLocaleString('en-US')} rows` : `${SOURCES[cfg.source].label.toLowerCase()}, all rows`,
    };
  });
}
