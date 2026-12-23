import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Download, FileSpreadsheet, Play, Save, Trash2 } from 'lucide-react';
import { Button, Card, Checkbox, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows, Table, TableCell, TableHead, TableHeaderCell, TableRow, Alert } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useCan } from '@/hooks/usePermissions';
import { formatNumber, useLocaleStore, useT } from '@/i18n';
import { ColumnPicker } from './ColumnPicker';
import { FilterEditor } from './FilterEditor';
import { ScheduleReportModal } from './ScheduleReportModal';
import {
  apiError,
  cleanConfig,
  colLabel,
  exportReport,
  PREVIEW_LIMIT,
  useBuilderSources,
  useDeleteReport,
  usePreviewReport,
  useSavedReports,
  useSaveReport,
  type Agg,
  type BuilderConfig,
  type Cell,
  type ReportResult,
  type SavedReport,
} from './reportBuilder.api';

// =============================================================================
// Reports → Report builder (/reports/builder, module report_builder).
// Pick a source, columns, filters, sort and an optional group-by; preview the
// first 100 rows; export CSV/Excel; save (own or shared with the school) and
// email a saved report on a schedule. The server holds the whitelist and the
// permission checks; this page only offers what GET /sources returned.
// =============================================================================

const emptyConfig = (source: string, firstColumn?: string): BuilderConfig => ({ source, columns: firstColumn ? [firstColumn] : [], filters: [] });

const ReportBuilderPage: React.FC = () => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const sources = useBuilderSources();
  const saved = useSavedReports();
  const previewM = usePreviewReport();
  const saveM = useSaveReport();
  const deleteM = useDeleteReport();
  const canSave = useCan('reportBuilder', 'create');
  const canExport = useCan('reportBuilder', 'export');
  const canShare = useCan('reportBuilder', 'approve');

  const [config, setConfig] = useState<BuilderConfig | null>(null);
  const [openId, setOpenId] = useState('');
  const [result, setResult] = useState<ReportResult | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [asNew, setAsNew] = useState(false);

  const list = sources.data ?? [];
  const source = list.find((s) => s.key === config?.source) ?? null;
  const openReport: SavedReport | null = (saved.data ?? []).find((r) => r.id === openId) ?? null;

  // Start on the first source the user may open.
  useEffect(() => {
    if (!config && list.length > 0) setConfig(emptyConfig(list[0].key, list[0].columns[0]?.key));
  }, [config, list]);

  const numberColumns = useMemo(() => (source?.columns ?? []).filter((c) => c.type === 'number'), [source]);
  const update = (patch: Partial<BuilderConfig>) => {
    setConfig((c) => (c ? { ...c, ...patch } : c));
    setResult(null);
  };

  const chooseSource = (key: string) => {
    const s = list.find((x) => x.key === key);
    setConfig(emptyConfig(key, s?.columns[0]?.key));
    setOpenId('');
    setResult(null);
  };

  const openSaved = (id: string) => {
    setOpenId(id);
    const r = (saved.data ?? []).find((x) => x.id === id);
    if (r) {
      setConfig({ ...r.config, filters: r.config.filters ?? [] });
      setResult(null);
    }
  };

  const run = () => {
    if (!config) return;
    previewM.mutate(cleanConfig(config), { onSuccess: setResult });
  };

  const doExport = async (format: 'csv' | 'xlsx') => {
    if (!config) return;
    setExporting(format);
    try {
      await exportReport(cleanConfig(config), format, lang === 'bn' ? 'bn' : 'en');
    } finally {
      setExporting(null);
    }
  };

  const startSave = () => {
    setName(openReport?.isOwner ? openReport.name : '');
    setShared(openReport?.isOwner ? openReport.isShared : false);
    setAsNew(!openReport?.isOwner);
    setSaveOpen(true);
  };
  const submitSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || !name.trim()) return;
    const id = !asNew && openReport?.isOwner ? openReport.id : undefined;
    saveM.mutate(
      { id, name: name.trim(), config: cleanConfig(config), isShared: canShare ? shared : false },
      {
        onSuccess: (r) => {
          setOpenId(r.id);
          setSaveOpen(false);
        },
      },
    );
  };

  const cell = (v: Cell, type?: string) => {
    if (v === null || v === undefined || v === '') return <span className="text-slate-400">—</span>;
    if (typeof v === 'boolean') return v ? t('Yes') : t('No');
    if (typeof v === 'number') return formatNumber(v);
    return type === 'enum' ? t(String(v)) : String(v);
  };

  if (sources.isLoading) return <SkeletonRows rows={6} />;
  if (sources.isError) return <ErrorState onRetry={() => sources.refetch()} />;
  if (list.length === 0 || !config) {
    return (
      <div className="space-y-5">
        <PageHeader title={t('Report builder')} />
        <EmptyState title={t('No data you can report on')} description={t('Ask an administrator for access to students, fees or another area first.')} />
      </div>
    );
  }

  const ready = config.columns.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('Report builder')}
        description={t('Pick the data, the columns and the filters. Preview the first {n} rows, then export, save or email it.', { n: PREVIEW_LIMIT })}
        actions={
          canShare ? (
            <Link to="/analytics/schedules" className="text-sm font-medium text-slate-700 hover:underline dark:text-slate-200">
              {t('Scheduled emails')}
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[22rem_1fr] gap-5 items-start">
        {/* ── Left: the report definition ── */}
        <div className="space-y-4">
          <Card className="p-4 space-y-3">
            <Select
              id="rb-saved"
              label={t('Saved reports')}
              value={openId}
              placeholder={saved.isLoading ? t('Loading…') : t('New report')}
              onChange={(e) => (e.target.value ? openSaved(e.target.value) : chooseSource(config.source))}
              options={(saved.data ?? []).map((r) => ({
                value: r.id,
                label: `${r.name}${r.isShared ? ` · ${t('Shared')}` : ''}${r.isOwner ? '' : ` · ${r.ownerName}`}`,
              }))}
            />
            {openReport?.isOwner && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-4 w-4" />}
                isLoading={deleteM.isPending}
                onClick={() => {
                  if (window.confirm(t('Delete “{name}”? Its scheduled emails stop too.', { name: openReport.name }))) {
                    deleteM.mutate(openReport.id, { onSuccess: () => chooseSource(config.source) });
                  }
                }}
              >
                {t('Delete saved report')}
              </Button>
            )}
            <Select
              id="rb-source"
              label={t('Data')}
              value={config.source}
              onChange={(e) => chooseSource(e.target.value)}
              options={list.map((s) => ({ value: s.key, label: colLabel(s, lang) }))}
            />
          </Card>

          <Card className="p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Columns')}</h2>
            <ColumnPicker columns={source?.columns ?? []} selected={config.columns} onChange={(columns) => update({ columns })} />
          </Card>

          <Card className="p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Filters')}</h2>
            <FilterEditor columns={source?.columns ?? []} filters={config.filters} onChange={(filters) => update({ filters })} />
          </Card>

          <Card className="p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Sort and group')}</h2>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Select
                id="rb-sort"
                label={t('Sort by')}
                value={config.sort?.column ?? ''}
                placeholder={t('Default order')}
                onChange={(e) => update({ sort: e.target.value ? { column: e.target.value, dir: config.sort?.dir ?? 'asc' } : undefined })}
                options={(source?.columns ?? []).filter((c) => c.sortable).map((c) => ({ value: c.key, label: colLabel(c, lang) }))}
              />
              <Select
                id="rb-sort-dir"
                label={t('Order')}
                value={config.sort?.dir ?? 'asc'}
                disabled={!config.sort}
                onChange={(e) => config.sort && update({ sort: { ...config.sort, dir: e.target.value as 'asc' | 'desc' } })}
                options={[
                  { value: 'asc', label: t('A → Z, low → high') },
                  { value: 'desc', label: t('Z → A, high → low') },
                ]}
              />
            </div>
            <Select
              id="rb-group"
              label={t('Group by')}
              value={config.groupBy?.column ?? ''}
              placeholder={t('No grouping')}
              onChange={(e) => update({ groupBy: e.target.value ? { column: e.target.value, agg: config.groupBy?.agg ?? 'count', aggColumn: config.groupBy?.aggColumn } : undefined })}
              options={(source?.columns ?? []).map((c) => ({ value: c.key, label: colLabel(c, lang) }))}
            />
            {config.groupBy && (
              <div className="grid grid-cols-2 gap-2">
                <Select
                  id="rb-agg"
                  label={t('Show')}
                  value={config.groupBy.agg}
                  onChange={(e) => update({ groupBy: { ...config.groupBy!, agg: e.target.value as Agg } })}
                  options={[
                    { value: 'count', label: t('Count') },
                    { value: 'sum', label: t('Total'), disabled: numberColumns.length === 0 },
                    { value: 'avg', label: t('Average'), disabled: numberColumns.length === 0 },
                  ]}
                />
                {config.groupBy.agg !== 'count' && (
                  <Select
                    id="rb-agg-column"
                    label={t('Of')}
                    value={config.groupBy.aggColumn ?? ''}
                    placeholder={t('Choose…')}
                    onChange={(e) => update({ groupBy: { ...config.groupBy!, aggColumn: e.target.value || undefined } })}
                    options={numberColumns.map((c) => ({ value: c.key, label: colLabel(c, lang) }))}
                  />
                )}
              </div>
            )}
          </Card>
        </div>

        {/* ── Right: actions + preview ── */}
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="brand" leftIcon={<Play className="h-4 w-4" />} onClick={run} isLoading={previewM.isPending} disabled={!ready}>
              {t('Run preview')}
            </Button>
            {canExport && (
              <>
                <Button type="button" variant="secondary" leftIcon={<Download className="h-4 w-4" />} onClick={() => doExport('csv')} isLoading={exporting === 'csv'} disabled={!ready || !!exporting}>
                  {t('Export CSV')}
                </Button>
                <Button type="button" variant="secondary" leftIcon={<FileSpreadsheet className="h-4 w-4" />} onClick={() => doExport('xlsx')} isLoading={exporting === 'xlsx'} disabled={!ready || !!exporting}>
                  {t('Export Excel')}
                </Button>
              </>
            )}
            {canSave && (
              <Button type="button" variant="secondary" leftIcon={<Save className="h-4 w-4" />} onClick={startSave} disabled={!ready}>
                {openReport?.isOwner ? t('Save changes') : t('Save report')}
              </Button>
            )}
            {canShare && (
              <Button
                type="button"
                variant="secondary"
                leftIcon={<CalendarClock className="h-4 w-4" />}
                onClick={() => setScheduleOpen(true)}
                disabled={!openReport}
                title={openReport ? undefined : t('Save the report first')}
              >
                {t('Email on a schedule')}
              </Button>
            )}
          </div>

          {previewM.isError && <Alert tone="danger">{apiError(previewM.error, t('Could not run the report.'))}</Alert>}

          {!result ? (
            <Card className="p-8">
              <EmptyState
                title={t('Nothing to show yet')}
                description={ready ? t('Press “Run preview” to see the first {n} rows.', { n: PREVIEW_LIMIT }) : t('Pick at least one column.')}
              />
            </Card>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {result.truncated
                  ? t('Showing the first {shown} of {total}.', { shown: formatNumber(result.rows.length), total: formatNumber(result.total) })
                  : t('{total} rows.', { total: formatNumber(result.total) })}
                {result.partial && ` ${t('Totals cover the first 50,000 rows only.')}`}
              </p>
              {result.rows.length === 0 ? (
                <Card className="p-8">
                  <EmptyState title={t('No rows match')} description={t('Change or remove a filter.')} />
                </Card>
              ) : (
                <Table>
                  <TableHead>
                    {result.columns.map((c) => (
                      <TableHeaderCell key={c.key} className={c.type === 'number' ? 'text-right' : undefined}>
                        {colLabel(c, lang)}
                      </TableHeaderCell>
                    ))}
                  </TableHead>
                  <tbody>
                    {result.rows.map((r, i) => (
                      <TableRow key={i}>
                        {result.columns.map((c) => (
                          <TableCell key={c.key} className={c.type === 'number' ? 'text-right tabular-nums' : undefined}>
                            {cell(r[c.key] ?? null, c.type)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </tbody>
                </Table>
              )}
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={openReport?.isOwner && !asNew ? t('Save changes') : t('Save report')}
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSaveOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit" form="rb-save-form" isLoading={saveM.isPending} disabled={!name.trim()}>{t('Save')}</Button>
          </div>
        }
      >
        <form id="rb-save-form" onSubmit={submitSave} className="space-y-3">
          <Input id="rb-save-name" label={t('Name')} required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          {canShare && (
            <Checkbox id="rb-save-shared" label={t('Share with the school')} description={t('Other staff with access to this data can open it.')} checked={shared} onChange={(e) => setShared(e.target.checked)} />
          )}
          {openReport?.isOwner && (
            <Checkbox id="rb-save-new" label={t('Save as a new report')} checked={asNew} onChange={(e) => setAsNew(e.target.checked)} />
          )}
        </form>
      </Modal>

      <ScheduleReportModal isOpen={scheduleOpen} onClose={() => setScheduleOpen(false)} report={openReport} />
    </div>
  );
};

export default ReportBuilderPage;
