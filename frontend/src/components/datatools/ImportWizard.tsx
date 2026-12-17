import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { formatNumber, useLocaleStore, useT } from '@/i18n';
import { apiErrorMessage } from '@/lib/properties.api';
import { cn } from '@/lib/cn';
import { duplicateTargets, fieldLabel, guessMapping, missingRequired, type DataToolsEntity, type ImportTarget } from './dataTools';
import { importRows, type ImportResult } from './dataTools.api';

// =============================================================================
// Track G import wizard: 1 Upload (CSV / Excel, read in the browser)
// → 2 Map columns to standard fields and custom properties → 3 Dry run with
// row errors → commit (valid rows only) → done.
// =============================================================================

type Step = 'upload' | 'map' | 'preview' | 'done';
const STEPS: Step[] = ['upload', 'map', 'preview', 'done'];
const STEP_LABELS: Record<Step, string> = { upload: 'Upload', map: 'Map columns', preview: 'Check', done: 'Done' };
const MAX_ROWS = 2000;

export const ImportWizard: React.FC<{
  isOpen: boolean;
  entity: DataToolsEntity;
  targets: ImportTarget[];
  title: string;
  onClose: () => void;
  onImported: () => void;
}> = ({ isOpen, entity, targets, title, onClose, onImported }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('upload');
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const missing = useMemo(() => missingRequired(mapping, targets), [mapping, targets]);
  const dups = useMemo(() => duplicateTargets(mapping), [mapping]);
  const targetLabel = (id: string) => {
    const tg = targets.find((x) => x.id === id);
    return tg ? fieldLabel(tg, lang) : id;
  };

  const reset = () => {
    setStep('upload');
    setFileName('');
    setHeaders([]);
    setRows([]);
    setMapping({});
    setResult(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  };
  const close = () => {
    reset();
    onClose();
  };

  const readFile = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false, raw: false });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false });
      if (!data.length) throw new Error(t('The file has no rows'));
      if (data.length > MAX_ROWS) throw new Error(t('At most {n} rows per import', { n: formatNumber(MAX_ROWS) }));
      const hs = Object.keys(data[0]);
      setFileName(file.name);
      setHeaders(hs);
      setRows(data);
      setMapping(guessMapping(hs, targets));
      setStep('map');
    } catch (e) {
      setError((e as Error).message || t('Could not read the file'));
    } finally {
      setBusy(false);
    }
  };

  const run = async (dryRun: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const clean = Object.fromEntries(Object.entries(mapping).filter(([, v]) => v));
      const res = await importRows(entity, rows, clean, dryRun);
      setResult(res);
      setStep(dryRun ? 'preview' : 'done');
      if (!dryRun) onImported();
    } catch (e) {
      setError(apiErrorMessage(e, t('The import failed')));
    } finally {
      setBusy(false);
    }
  };

  const stepIndex = STEPS.indexOf(step);

  const footer = (
    <div className="flex flex-wrap justify-between gap-2">
      <Button variant="ghost" onClick={step === 'map' ? reset : step === 'preview' ? () => setStep('map') : close} disabled={busy}>
        {step === 'upload' || step === 'done' ? t('Close') : t('Back')}
      </Button>
      {step === 'map' && (
        <Button variant="primary" onClick={() => run(true)} isLoading={busy} disabled={missing.length > 0 || dups.length > 0}>
          {t('Check rows')}
        </Button>
      )}
      {step === 'preview' && result && (
        <Button variant="primary" onClick={() => run(false)} isLoading={busy} disabled={result.valid === 0}>
          {t('Import {n} valid rows', { n: formatNumber(result.valid) })}
        </Button>
      )}
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={close} size="2xl" title={title} footer={footer} closeOnBackdrop={false}>
      <ol className="mb-4 flex flex-wrap items-center gap-2 text-xs" aria-label={t('Import steps')}>
        {STEPS.map((s, i) => (
          <li key={s} aria-current={s === step ? 'step' : undefined} className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex h-6 w-6 items-center justify-center rounded-full font-semibold tabular-nums',
                i < stepIndex ? 'bg-emerald-600 text-white' : i === stepIndex ? 'bg-[#0a0a0a] text-white' : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300',
              )}
            >
              {formatNumber(i + 1)}
            </span>
            <span className={cn(i === stepIndex ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400')}>{t(STEP_LABELS[s])}</span>
            {i < STEPS.length - 1 && <span aria-hidden className="text-slate-300">›</span>}
          </li>
        ))}
      </ol>

      {error && (
        <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-500/10 p-3 text-sm text-red-800 dark:text-red-200">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      {step === 'upload' && (
        <div className="space-y-3">
          <label
            htmlFor="import-file"
            className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-white/15 p-8 text-center cursor-pointer hover:bg-slate-50 dark:hover:bg-white/3 focus-within:ring-2 focus-within:ring-[#0a0a0a]"
          >
            <Upload className="w-8 h-8 text-slate-400" aria-hidden />
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{busy ? t('Reading the file…') : t('Choose a CSV or Excel file')}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t('The first row must hold the column names. Up to {n} rows.', { n: formatNumber(MAX_ROWS) })}</span>
            <input
              id="import-file"
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readFile(f);
              }}
            />
          </label>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('Columns you can fill')}: {targets.map((tg) => `${fieldLabel(tg, lang)}${tg.required ? ' *' : ''}`).join(', ')}
          </p>
        </div>
      )}

      {step === 'map' && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <FileSpreadsheet className="w-4 h-4" aria-hidden />
            {t('{file}: {n} rows', { file: fileName, n: formatNumber(rows.length) })}
          </p>
          {missing.length > 0 && (
            <p role="alert" className="text-sm text-amber-800 dark:text-amber-200">
              {t('Map a column to')}: {missing.map((m) => fieldLabel(m, lang)).join(', ')}
            </p>
          )}
          {dups.length > 0 && (
            <p role="alert" className="text-sm text-amber-800 dark:text-amber-200">
              {t('Each field can take one column only')}: {dups.map(targetLabel).join(', ')}
            </p>
          )}
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-white/3">
                  <th scope="col" className="table-header">{t('Column in file')}</th>
                  <th scope="col" className="table-header">{t('Example')}</th>
                  <th scope="col" className="table-header">{t('Import into')}</th>
                </tr>
              </thead>
              <tbody>
                {headers.map((h) => (
                  <tr key={h} className="border-t border-slate-100 dark:border-white/5">
                    <td className="table-cell font-medium">{h}</td>
                    <td className="table-cell text-slate-500 max-w-48 truncate" title={String(rows[0]?.[h] ?? '')}>
                      {String(rows[0]?.[h] ?? '')}
                    </td>
                    <td className="table-cell">
                      <select
                        aria-label={t('Import {col} into', { col: h })}
                        className="input-field min-h-10"
                        value={mapping[h] ?? ''}
                        onChange={(e) => setMapping((m) => ({ ...m, [h]: e.target.value }))}
                      >
                        <option value="">{t("Don't import")}</option>
                        <optgroup label={t('Fields')}>
                          {targets.filter((x) => x.source === 'standard').map((x) => (
                            <option key={x.id} value={x.id}>
                              {fieldLabel(x, lang)}
                              {x.required ? ' *' : ''}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label={t('Custom properties')}>
                          {targets.filter((x) => x.source === 'custom').map((x) => (
                            <option key={x.id} value={x.id}>
                              {fieldLabel(x, lang)}
                              {x.required ? ' *' : ''}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(step === 'preview' || step === 'done') && result && (
        <div className="space-y-3">
          {step === 'done' ? (
            <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 p-3 text-sm text-emerald-900 dark:text-emerald-100">
              <CheckCircle2 className="w-5 h-5" aria-hidden />
              {t('{n} records imported.', { n: formatNumber(result.created) })}
              {result.errorCount > 0 && ` ${t('{n} rows were skipped because of errors.', { n: formatNumber(result.errorCount) })}`}
            </p>
          ) : (
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                [t('Rows in file'), result.total, 'text-slate-900 dark:text-white'],
                [t('Ready to import'), result.valid, 'text-emerald-700 dark:text-emerald-300'],
                [t('Rows with errors'), result.errorCount, result.errorCount ? 'text-red-700 dark:text-red-300' : 'text-slate-900 dark:text-white'],
              ].map(([label, n, cls]) => (
                <div key={String(label)} className="rounded-lg border border-slate-200 dark:border-white/10 p-3">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className={cn('text-xl font-semibold tabular-nums', String(cls))}>{formatNumber(Number(n))}</dd>
                </div>
              ))}
            </dl>
          )}
          {result.errors.length > 0 && (
            <div className="max-h-72 overflow-auto rounded-lg border border-red-200 dark:border-red-500/30">
              <table className="w-full text-sm">
                <caption className="sr-only">{t('Rows with errors')}</caption>
                <thead>
                  <tr className="bg-red-50 dark:bg-red-500/10">
                    <th scope="col" className="table-header w-20">{t('Row')}</th>
                    <th scope="col" className="table-header">{t('Problem')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.errors.map((e) => (
                    <tr key={e.row} className="border-t border-red-100 dark:border-red-500/20">
                      {/* +1: the header line is row 1 of the file */}
                      <td className="table-cell tabular-nums">{formatNumber(e.row + 1)}</td>
                      <td className="table-cell">{e.issues.join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {step === 'preview' && result.errorCount > 0 && result.valid > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('Rows with errors are skipped. Fix them in the file and import them again later.')}</p>
          )}
        </div>
      )}
    </Modal>
  );
};
