import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Eye, Plus, RotateCcw, Save, Star, Trash2, Upload, X } from 'lucide-react';
import { Button, Checkbox, Input, Select, Skeleton, Textarea, ErrorState, Badge } from '../../../components/ui';
import { ConfirmModal } from '../../../components/common/ConfirmModal';
import { useT } from '../../../i18n';
import { PdfViewerModal } from '../../fees/PrintDocuments';
import { DocPreview } from './DocPreview';
import {
  FIELD_OPTIONS,
  HEX_COLOR,
  LANGUAGE_OPTIONS,
  PAPER_OPTIONS,
  contrastOnWhite,
  normaliseSettings,
  setIn,
  settingsChanged,
  signatureImageError,
  type PrintDocType,
  type PrintTemplateView,
  type TemplateSettings,
} from './printDesign.logic';
import {
  fetchPreviewPdf,
  usePreviewModel,
  usePrintTemplates,
  useSaveTemplate,
  useTemplateAction,
  useUseBuiltIn,
} from './printTemplates.api';

// =============================================================================
// P3 Settings → Print designs (ADMIN). Form on the left, live preview on the
// right (stacked on mobile). The preview model comes from the server, so the
// labels, numbers and amount-in-words match the PDF exactly.
// =============================================================================

interface Draft {
  id: string | null;
  name: string;
  isDefault: boolean;
  settings: TemplateSettings;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const h = setTimeout(() => setV(value), ms);
    return () => clearTimeout(h);
  }, [value, ms]);
  return v;
}

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <fieldset className="space-y-3 border-t border-slate-200 dark:border-white/10 pt-4 first:border-t-0 first:pt-0">
    <legend className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{title}</legend>
    {children}
  </fieldset>
);

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

const PrintDesignsTab: React.FC = () => {
  const t = useT();
  const [docType, setDocType] = useState<PrintDocType>('RECEIPT');
  const { data: templates, isLoading, isError, refetch } = usePrintTemplates(docType);
  const [selectedKey, setSelectedKey] = useState<string>('builtin');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [previewData, setPreviewData] = useState<'latest' | 'sample'>('latest');
  const [pdfOpen, setPdfOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useSaveTemplate();
  const action = useTemplateAction();
  const builtIn = useUseBuiltIn();

  const selected: PrintTemplateView | undefined = useMemo(
    () => templates?.find((tpl) => (tpl.id ?? 'builtin') === selectedKey) ?? templates?.find((tpl) => tpl.isDefault) ?? templates?.[0],
    [templates, selectedKey],
  );

  // Load the selected design into the form.
  useEffect(() => {
    if (!selected) return;
    setDraft({
      id: selected.id,
      name: selected.builtIn ? t('My {type} design', { type: docType === 'INVOICE' ? t('invoice') : t('receipt') }) : selected.name,
      isDefault: selected.builtIn ? true : selected.isDefault,
      settings: selected.settings,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.updatedAt, docType]);

  const settings = draft?.settings ?? null;
  const debounced = useDebounced(settings, 400);
  const preview = usePreviewModel(docType, debounced, previewData);
  const dirty = !!draft && !!selected && (settingsChanged(draft.settings, selected.settings) || (!selected.builtIn && draft.name !== selected.name));

  const update = (path: Array<string | number>, value: unknown) =>
    setDraft((d) => (d ? { ...d, settings: normaliseSettings(setIn(d.settings, path, value)) } : d));

  const switchType = (type: PrintDocType) => {
    setDocType(type);
    setSelectedKey('builtin');
    setDraft(null);
  };

  const onSave = () => {
    if (!draft) return;
    if (!draft.name.trim()) return toast.error(t('Give the design a name'));
    if (!HEX_COLOR.test(draft.settings.accentColor)) return toast.error(t('Use a colour like #1e3a8a'));
    save.mutate(
      { id: draft.id, docType, name: draft.name.trim(), isDefault: draft.isDefault, settings: draft.settings },
      {
        onSuccess: (saved) => {
          toast.success(t('Print design saved'));
          setSelectedKey(saved.id ?? 'builtin');
        },
        onError: (e: unknown) => toast.error((e as { response?: { data?: { message?: string } } })?.response?.data?.message || t('Could not save the design')),
      },
    );
  };

  const run = (kind: 'default' | 'reset' | 'delete') => {
    if (!draft?.id) return;
    action.mutate(
      { action: kind, id: draft.id },
      {
        onSuccess: () => {
          toast.success(kind === 'default' ? t('Default design set') : kind === 'reset' ? t('Design reset to the standard layout') : t('Print design deleted'));
          if (kind === 'delete') setSelectedKey('builtin');
          setConfirmDelete(false);
        },
        onError: () => toast.error(t('Something went wrong')),
      },
    );
  };

  const addSignatureImage = async (index: number, file: File | undefined) => {
    if (!file) return;
    const dataUrl = await readFile(file);
    const err = signatureImageError(dataUrl);
    if (err) return toast.error(t(err));
    update(['signatures', index, 'image'], dataUrl);
  };

  if (isError) return <ErrorState onRetry={() => refetch()} message={t('Could not load print designs.')} />;

  const s = draft?.settings;
  const lowContrast = s ? contrastOnWhite(s.accentColor) < 3 : false;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('Print designs')}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t('Design the invoices and money receipts your school prints. The default design is used for every print and PDF download.')}
        </p>
      </div>

      <div role="tablist" aria-label={t('Document type')} className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5">
        {(['RECEIPT', 'INVOICE'] as const).map((type) => (
          <button
            key={type}
            role="tab"
            type="button"
            aria-selected={docType === type}
            onClick={() => switchType(type)}
            className={`px-4 py-1.5 text-sm font-semibold rounded-md ${docType === type ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300'}`}
          >
            {type === 'RECEIPT' ? t('Money receipt') : t('Invoice')}
          </button>
        ))}
      </div>

      {isLoading || !draft || !s ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label={t('Design')}
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              containerClassName="min-w-56 flex-1"
              options={(templates ?? []).map((tpl) => ({
                value: tpl.id ?? 'builtin',
                label: `${tpl.builtIn ? t('Standard design') : tpl.name}${tpl.isDefault ? ` — ${t('default')}` : ''}`,
              }))}
            />
            <Button variant="secondary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setDraft((d) => (d ? { ...d, id: null, name: `${d.name} ${t('(copy)')}`, isDefault: false } : d))}>
              {t('Save as new')}
            </Button>
          </div>
          {selected?.builtIn && <p className="text-xs text-slate-500 dark:text-slate-400">{t('The standard design cannot be changed. Saving creates your own design.')}</p>}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* ── Form ─────────────────────────────────────────────── */}
            <div className="space-y-5 min-w-0">
              <Section title={t('Design')}>
                <Input label={t('Name')} value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                <Checkbox label={t('Use as the default design')} checked={draft.isDefault} onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })} />
              </Section>

              <Section title={t('Paper and language')}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select label={t('Paper size')} value={s.paper} onChange={(e) => update(['paper'], e.target.value)} options={PAPER_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))} />
                  <Select label={t('Language')} value={s.language} onChange={(e) => update(['language'], e.target.value)} options={LANGUAGE_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))} />
                </div>
                <Checkbox
                  label={t('Bangla digits (০১২৩…)')}
                  description={s.language !== 'bn' ? t('Available when the language is Bangla.') : undefined}
                  disabled={s.language !== 'bn'}
                  checked={s.banglaDigits}
                  onChange={(e) => update(['banglaDigits'], e.target.checked)}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="p3-font" className="field-label">{t('Text size')}: {s.fontSize}</label>
                    <input id="p3-font" type="range" min={7} max={14} step={0.5} value={s.fontSize} onChange={(e) => update(['fontSize'], Number(e.target.value))} className="w-full accent-primary-600" />
                  </div>
                  <div>
                    <label htmlFor="p3-accent" className="field-label">{t('Accent colour')}</label>
                    <div className="flex items-center gap-2">
                      <input id="p3-accent" type="color" value={HEX_COLOR.test(s.accentColor) ? s.accentColor : '#1e3a8a'} onChange={(e) => update(['accentColor'], e.target.value)} className="h-10 w-12 rounded border border-slate-300 bg-transparent" />
                      <Input aria-label={t('Accent colour')} value={s.accentColor} maxLength={7} onChange={(e) => update(['accentColor'], e.target.value)} containerClassName="flex-1" />
                    </div>
                    {lowContrast && <p className="field-hint text-amber-700 dark:text-amber-300">{t('This colour is light — headings may be hard to read when printed.')}</p>}
                  </div>
                </div>
                <Input label={t('Title (leave empty for the standard title)')} value={s.title} maxLength={60} onChange={(e) => update(['title'], e.target.value)} />
              </Section>

              <Section title={t('Header')}>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('Logo, name, address and EIIN come from Settings → Institution Profile and Branding.')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {([
                    ['showLogo', 'Logo'],
                    ['showName', 'School name'],
                    ['showNameBn', 'Bangla name'],
                    ['showAddress', 'Address'],
                    ['showPhone', 'Phone'],
                    ['showEmail', 'Email'],
                    ['showEiin', 'EIIN'],
                  ] as const).map(([key, label]) => (
                    <Checkbox key={key} label={t(label)} checked={s.header[key]} onChange={(e) => update(['header', key], e.target.checked)} />
                  ))}
                </div>
                {s.header.customLines.map((line, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <Input label={i === 0 ? t('Extra lines') : undefined} aria-label={t('Extra line {n}', { n: i + 1 })} value={line} maxLength={120} onChange={(e) => update(['header', 'customLines', i], e.target.value)} containerClassName="flex-1" />
                    <Button variant="ghost" size="icon-sm" aria-label={t('Remove line')} onClick={() => update(['header', 'customLines'], s.header.customLines.filter((_, k) => k !== i))}>
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
                {s.header.customLines.length < 4 && (
                  <Button variant="ghost" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => update(['header', 'customLines'], [...s.header.customLines, ''])}>
                    {t('Add a line (registration no., slogan…)')}
                  </Button>
                )}
              </Section>

              <Section title={t('What to show')}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FIELD_OPTIONS.filter((f) => !f.only || f.only === docType).map((f) => (
                    <Checkbox key={f.key} label={t(f.label)} checked={s.fields[f.key]} onChange={(e) => update(['fields', f.key], e.target.checked)} />
                  ))}
                </div>
              </Section>

              <Section title={t('Signatures')}>
                {s.signatures.map((sig, i) => (
                  <div key={i} className="flex flex-wrap items-end gap-2">
                    <Input label={i === 0 ? t('Label') : undefined} aria-label={t('Signature {n} label', { n: i + 1 })} value={sig.label} maxLength={40} onChange={(e) => update(['signatures', i, 'label'], e.target.value)} containerClassName="flex-1 min-w-40" />
                    {sig.image ? (
                      <span className="inline-flex items-center gap-1">
                        <img src={sig.image} alt={t('Signature image')} className="h-9 max-w-24 object-contain bg-white rounded border border-slate-200" />
                        <Button variant="ghost" size="icon-sm" aria-label={t('Remove image')} onClick={() => update(['signatures', i, 'image'], null)}><X className="w-4 h-4" /></Button>
                      </span>
                    ) : (
                      <label className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-slate-300 dark:border-white/15 text-sm cursor-pointer">
                        <Upload className="w-4 h-4" aria-hidden /> {t('Image')}
                        <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => addSignatureImage(i, e.target.files?.[0])} />
                      </label>
                    )}
                    <Button variant="ghost" size="icon-sm" aria-label={t('Remove signature')} onClick={() => update(['signatures'], s.signatures.filter((_, k) => k !== i))}><Trash2 className="w-4 h-4" /></Button>
                  </div>
                ))}
                {s.signatures.length < 3 && (
                  <Button variant="ghost" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => update(['signatures'], [...s.signatures, { label: '', image: null }])}>
                    {t('Add signature line')}
                  </Button>
                )}
              </Section>

              <Section title={t('Footer and watermark')}>
                <Textarea label={t('Footer note / terms')} value={s.footerNote} maxLength={500} rows={2} onChange={(e) => update(['footerNote'], e.target.value)} />
                <Select
                  label={t('Watermark')}
                  value={s.watermark}
                  onChange={(e) => update(['watermark'], e.target.value)}
                  options={[{ value: 'AUTO', label: t('"PAID" or "DUE" automatically') }, { value: 'NONE', label: t('None') }]}
                />
                {s.paper === 'A4_2COPY' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input label={t('Office copy label')} value={s.copyLabels.office} maxLength={30} onChange={(e) => update(['copyLabels', 'office'], e.target.value)} />
                    <Input label={t('Student copy label')} value={s.copyLabels.student} maxLength={30} onChange={(e) => update(['copyLabels', 'student'], e.target.value)} />
                  </div>
                )}
              </Section>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <Button leftIcon={<Save className="w-4 h-4" />} isLoading={save.isPending} onClick={onSave} disabled={!dirty && !!draft.id && draft.isDefault === selected?.isDefault}>
                  {draft.id ? t('Save') : t('Save design')}
                </Button>
                {draft.id && !selected?.isDefault && (
                  <Button variant="secondary" leftIcon={<Star className="w-4 h-4" />} onClick={() => run('default')} isLoading={action.isPending}>{t('Make default')}</Button>
                )}
                {draft.id && (
                  <Button variant="secondary" leftIcon={<RotateCcw className="w-4 h-4" />} onClick={() => run('reset')}>{t('Reset to standard')}</Button>
                )}
                {!selected?.builtIn && templates?.some((tpl) => tpl.builtIn && !tpl.isDefault) && (
                  <Button variant="ghost" onClick={() => builtIn.mutate(docType, { onSuccess: () => toast.success(t('Standard design is now the default')) })}>{t('Use the standard design as default')}</Button>
                )}
                {draft.id && (
                  <Button variant="danger-soft" leftIcon={<Trash2 className="w-4 h-4" />} onClick={() => setConfirmDelete(true)}>{t('Delete')}</Button>
                )}
              </div>
            </div>

            {/* ── Live preview ─────────────────────────────────────── */}
            <div className="min-w-0 xl:sticky xl:top-4 self-start space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('Live preview')} {preview.isFetching && <span className="text-xs font-normal text-slate-500">· {t('updating…')}</span>}
                </p>
                <div className="flex items-center gap-2">
                  <Select aria-label={t('Preview data')} value={previewData} onChange={(e) => setPreviewData(e.target.value as 'latest' | 'sample')} options={[{ value: 'latest', label: t('Latest real document') }, { value: 'sample', label: t('Sample data') }]} className="w-auto" />
                  <Button variant="secondary" size="sm" leftIcon={<Eye className="w-4 h-4" />} onClick={() => setPdfOpen(true)}>{t('PDF')}</Button>
                </div>
              </div>
              {preview.data?.sample && previewData === 'latest' && <Badge variant="info">{t('No documents yet — showing sample data')}</Badge>}
              {preview.isError && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{t('The preview could not be built. Check the highlighted values.')}</p>}
              <div className="rounded-xl bg-slate-100 dark:bg-white/5 p-3">
                {preview.data ? <DocPreview model={preview.data.model} /> : <Skeleton className="h-96" />}
              </div>
            </div>
          </div>
        </>
      )}

      {pdfOpen && settings && (
        <PdfViewerModal
          title={t('Print design PDF preview')}
          filename={`preview-${docType.toLowerCase()}.pdf`}
          loadKey={JSON.stringify(settings) + previewData}
          load={() => fetchPreviewPdf(docType, settings, previewData)}
          onClose={() => setPdfOpen(false)}
        />
      )}
      <ConfirmModal
        isOpen={confirmDelete}
        title={t('Delete print design')}
        message={t('Delete "{name}"? Prints will use the standard design if it was the default.', { name: draft?.name ?? '' })}
        confirmLabel={t('Delete')}
        variant="danger"
        isLoading={action.isPending}
        onConfirm={() => run('delete')}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
};

export default PrintDesignsTab;
