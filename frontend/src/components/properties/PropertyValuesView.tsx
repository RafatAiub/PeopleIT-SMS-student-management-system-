import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil } from 'lucide-react';
import { Button, Skeleton } from '@/components/ui';
import { formatCurrency, formatDate, formatNumber, useLocaleStore, useT } from '@/i18n';
import { apiErrorMessage, fieldErrors, usePatchRecordValues, useRecordValues } from '@/lib/properties.api';
import {
  formatPropertyValue,
  formProperties,
  propertyLabel,
  toPayload,
  validateForm,
  type PropertyDefinition,
  type PropertyValues,
} from '@/lib/properties';
import { ReadOnlyFiles } from './PropertyInput';
import { PropertyFieldsForm, useFormProperties } from './PropertyFieldsForm';
import { ManagePropertiesLink } from './ManagePropertiesLink';

// =============================================================================
// Read-only custom properties of a record, grouped. With `recordId` +
// `editable`, an Edit button opens the same fields inline and saves them
// through PATCH /properties/:entity/:id/values (activity is recorded).
// Without `values`, the values are loaded from the generic endpoint.
// =============================================================================

export interface PropertyValuesViewProps {
  entity: string;
  /** Stored values (e.g. student.customFields). Omit to load by recordId. */
  values?: unknown;
  recordId?: string;
  editable?: boolean;
  /** Hide properties without a value (default false: shown as "—"). */
  hideEmpty?: boolean;
  title?: string | null;
  className?: string;
  onSaved?: (values: PropertyValues) => void;
}

export function useDisplayValue() {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  return (def: Pick<PropertyDefinition, 'type' | 'options' | 'validation'>, value: unknown) =>
    formatPropertyValue(def, value, {
      lang,
      formatMoney: (n) => formatCurrency(n, { decimals: def.validation?.decimals ?? 2 }),
      formatNumber: (n) => formatNumber(n),
      formatDate: (iso) => formatDate(iso, def.type === 'datetime'),
      yes: t('Yes'),
      no: t('No'),
    });
}

const asObj = (v: unknown): PropertyValues => (v && typeof v === 'object' && !Array.isArray(v) ? (v as PropertyValues) : {});
const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

export const PropertyValuesView: React.FC<PropertyValuesViewProps> = ({
  entity,
  values: given,
  recordId,
  editable,
  hideEmpty,
  title,
  className,
  onSaved,
}) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const display = useDisplayValue();
  const { definitions, groups, isLoading } = useFormProperties(entity);
  const loaded = useRecordValues(entity, recordId, given === undefined || !!editable);
  const patch = usePatchRecordValues(entity);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PropertyValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<PropertyValues | null>(null);

  const values = saved ?? (loaded.data?.values ?? asObj(given));
  const editableKeys = new Set(loaded.data?.editable ?? []);
  const canEditAny = !!editable && !!recordId && definitions.some((d) => editableKeys.has(d.key) && d.showOnEdit);
  const sections = formProperties(definitions, groups, 'edit')
    .map((s) => ({ ...s, properties: s.properties.filter((d) => !hideEmpty || !isEmpty(values[d.key])) }))
    .filter((s) => s.properties.length);
  // Formulas are not edited, but still shown on the record.
  const formulas = definitions.filter((d) => d.type === 'formula' && !d.archivedAt && !d.showOnEdit && (!hideEmpty || !isEmpty(values[d.key])));

  if (isLoading || (given === undefined && loaded.isLoading)) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (definitions.filter((d) => !d.archivedAt).length === 0) return null;
  if (!editing && sections.length === 0 && formulas.length === 0) return null;

  const heading = title === undefined ? t('Additional details') : title;

  const startEdit = () => {
    setDraft({ ...values });
    setErrors({});
    setEditing(true);
  };

  const save = async () => {
    const defs = definitions.map((d) => ({ ...d, canEdit: d.canEdit && editableKeys.has(d.key) }));
    const errs = validateForm(defs, draft, 'edit');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      const res = await patch.mutateAsync({ id: recordId!, values: toPayload(defs, draft, 'edit') });
      setSaved(res.values);
      setEditing(false);
      onSaved?.(res.values);
      toast.success(t('Saved'));
    } catch (e) {
      const fe = fieldErrors(e);
      setErrors(fe);
      if (!Object.keys(fe).length) toast.error(apiErrorMessage(e, t('Could not save. Try again.')));
    }
  };

  return (
    <section className={className ?? 'space-y-3'}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {heading && <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{heading}</h3>}
        <div className="flex items-center gap-3 ml-auto">
          <ManagePropertiesLink object={entity} />
          {canEditAny && !editing && (
            <Button size="sm" variant="outline" onClick={startEdit}>
              <Pencil className="w-3.5 h-3.5 mr-1" aria-hidden />
              {t('Edit')}
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="space-y-4">
          <PropertyFieldsForm
            entity={entity}
            mode="edit"
            title={null}
            values={draft}
            onChange={setDraft}
            errors={errors}
            recordId={recordId}
            recordBranchId={loaded.data?.record.branchId}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={patch.isPending}>
              {t('Cancel')}
            </Button>
            <Button size="sm" onClick={save} disabled={patch.isPending}>
              {patch.isPending ? t('Saving…') : t('Save')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {sections.map(({ group, properties }) => (
            <div key={group?.id ?? 'ungrouped'}>
              {(group || sections.length > 1) && (
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                  {group ? (lang === 'bn' && group.nameBn ? group.nameBn : t(group.name)) : t('Other')}
                </p>
              )}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {properties.map((def) => (
                  <ValueRow key={def.id} def={def} value={values[def.key]} display={display} lang={lang} />
                ))}
              </dl>
            </div>
          ))}
          {formulas.length > 0 && (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              {formulas.map((def) => (
                <ValueRow key={def.id} def={def} value={values[def.key]} display={display} lang={lang} />
              ))}
            </dl>
          )}
        </>
      )}
    </section>
  );
};

const ValueRow: React.FC<{
  def: PropertyDefinition;
  value: unknown;
  display: ReturnType<typeof useDisplayValue>;
  lang: string;
}> = ({ def, value, display, lang }) => {
  let body: React.ReactNode;
  if (def.type === 'file' || def.type === 'image') body = <ReadOnlyFiles value={value} single={def.type === 'image'} />;
  else if (def.type === 'url' && typeof value === 'string' && value)
    body = (
      <a href={value} target="_blank" rel="noopener noreferrer" className="text-primary-600 dark:text-slate-100 hover:underline break-all">
        {value}
      </a>
    );
  else if (def.type === 'email' && typeof value === 'string' && value)
    body = (
      <a href={`mailto:${value}`} className="text-primary-600 dark:text-slate-100 hover:underline break-all">
        {value}
      </a>
    );
  else if (def.type === 'phone' && typeof value === 'string' && value)
    body = (
      <a href={`tel:${value}`} className="text-primary-600 dark:text-slate-100 hover:underline">
        {value}
      </a>
    );
  else body = display(def, value) || '—';
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{propertyLabel(def, lang)}</dt>
      <dd className="text-sm text-slate-900 dark:text-slate-100 break-words whitespace-pre-line">{body}</dd>
    </div>
  );
};

export default PropertyValuesView;
