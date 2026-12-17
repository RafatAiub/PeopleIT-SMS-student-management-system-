import React, { useMemo } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import FileUpload from '@/components/common/FileUpload';
import FileLink from '@/components/common/FileLink';
import AuthedImage from '@/components/common/AuthedImage';
import type { FileDto } from '@/api/files.api';
import { ACCEPT_IMAGES, type FilePurpose } from '@/lib/files.logic';
import { formatNumber, useLocaleStore, useT } from '@/i18n';
import {

  previewFormula,
  propertyLabel,
  type PropertyDefinition,
  type PropertyValues,
  type RefValue,
} from '@/lib/properties';
import { RefPicker } from './RefPicker';
import { fileOpenUrl, idsOf, usePropertyFiles } from './usePropertyFiles';

// =============================================================================
// One input for one property, for every T17 type. Value shapes match the
// server (see lib/properties.ts): numbers as numbers or typed text, date as
// YYYY-MM-DD, datetime as ISO, multiselect as string[], file as id[], image as
// one id, user/record as { id, label }.
// =============================================================================

export interface PropertyInputProps {
  def: PropertyDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  disabled?: boolean;
  /** Whole form values (formula preview). */
  values?: PropertyValues;
  /** Object the form belongs to (file purpose / upload entity). */
  entity?: string;
  recordId?: string;
}

const str = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? '' : String(v));

/** ISO → value for <input type="datetime-local"> in local time. */
function toLocalInput(iso: unknown): string {
  if (typeof iso !== 'string' || !iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const FilesField: React.FC<{
  def: PropertyDefinition;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  entity?: string;
  recordId?: string;
  single?: boolean;
}> = ({ def, value, onChange, disabled, entity, recordId, single }) => {
  const ids = idsOf(value);
  const { files } = usePropertyFiles(ids);
  const purpose: FilePurpose = entity === 'STUDENT' && recordId ? 'student_document' : 'general';
  const shown: FileDto[] = useMemo(() => ids.map((id) => files.find((f) => f.id === id)).filter((f): f is FileDto => !!f), [ids, files]);
  const set = (list: FileDto[]) => {
    const next = list.map((f) => f.id);
    onChange(single ? next[0] ?? null : next);
  };
  return (
    <div className="space-y-2">
      {single && ids[0] && (
        <AuthedImage src={fileOpenUrl(ids[0])} alt={def.label} className="h-24 w-24 rounded-lg object-cover border border-slate-200 dark:border-white/10" />
      )}
      <FileUpload
        value={shown}
        onChange={set}
        purpose={purpose}
        entityType={purpose === 'student_document' ? 'student' : undefined}
        entityId={purpose === 'student_document' ? recordId : undefined}
        multiple={!single}
        accept={single ? ACCEPT_IMAGES : undefined}
        capture={single}
        disabled={disabled}
      />
    </div>
  );
};

export const PropertyInput: React.FC<PropertyInputProps> = ({ def, value, onChange, error, disabled, values, entity, recordId }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const fieldId = `prop_${def.key}`;
  const hintId = `${fieldId}-hint`;
  const errId = `${fieldId}-error`;
  const describedBy = error ? errId : def.helpText || def.description ? hintId : undefined;
  const label = propertyLabel(def, lang);
  const readOnly = disabled || def.canEdit === false;
  const common = {
    id: fieldId,
    name: `custom_${def.key}`,
    disabled: readOnly,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
    placeholder: def.placeholder ?? undefined,
    className: `input-field ${error ? 'border-rose-500 focus:ring-rose-500' : ''}`,
  } as const;

  let control: React.ReactNode;
  let isGroup = false;
  switch (def.type) {
    case 'textarea':
      control = (
        <textarea
          {...common}
          rows={3}
          maxLength={def.validation?.maxLength ?? 5000}
          value={str(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case 'number':
    case 'currency':
    case 'percent': {
      const isMoney = def.type === 'currency';
      const isPct = def.type === 'percent';
      control = (
        <div className="relative">
          {isMoney && (
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden>
              {def.validation?.currency && def.validation.currency !== 'BDT' ? def.validation.currency : '৳'}
            </span>
          )}
          <input
            {...common}
            className={`${common.className} ${isMoney ? 'pl-8' : ''} ${isPct ? 'pr-8' : ''}`}
            type="number"
            inputMode="decimal"
            step={isMoney ? '0.01' : def.validation?.decimals ? String(10 ** -def.validation.decimals) : 'any'}
            min={isPct ? 0 : typeof def.validation?.min === 'number' ? def.validation.min : undefined}
            max={isPct ? 100 : typeof def.validation?.max === 'number' ? def.validation.max : undefined}
            value={str(value)}
            onChange={(e) => onChange(e.target.value)}
            onBlur={(e) => {
              if (isMoney && e.target.value !== '' && Number.isFinite(Number(e.target.value))) onChange(Number(Number(e.target.value).toFixed(2)));
            }}
          />
          {isPct && (
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden>
              %
            </span>
          )}
        </div>
      );
      break;
    }
    case 'phone':
      control = <input {...common} type="tel" inputMode="tel" autoComplete="tel" value={str(value)} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'email':
      control = <input {...common} type="email" autoComplete="email" value={str(value)} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'url':
      control = <input {...common} type="url" inputMode="url" value={str(value)} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'date':
      control = (
        <input
          {...common}
          type="date"
          min={typeof def.validation?.min === 'string' ? def.validation.min : undefined}
          max={typeof def.validation?.max === 'string' ? def.validation.max : undefined}
          value={str(value).slice(0, 10)}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case 'datetime':
      control = (
        <input
          {...common}
          type="datetime-local"
          value={toLocalInput(value)}
          onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
        />
      );
      break;
    case 'select':
      control = (
        <select {...common} value={str(value)} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{def.placeholder || t('Select…')}</option>
          {def.options.map((o) => (
            <option key={o.value} value={o.value}>
              {lang === 'bn' && o.labelBn ? o.labelBn : o.label}
            </option>
          ))}
        </select>
      );
      break;
    case 'radio':
    case 'multiselect': {
      isGroup = true;
      const multi = def.type === 'multiselect';
      const selected = multi ? (Array.isArray(value) ? (value as string[]) : value ? [String(value)] : []) : [str(value)];
      control = (
        <div
          role={multi ? 'group' : 'radiogroup'}
          aria-labelledby={`${fieldId}-label`}
          aria-describedby={describedBy}
          className="flex flex-wrap gap-x-4 gap-y-2 py-1"
        >
          {def.options.map((o) => {
            const on = selected.includes(o.value);
            return (
              <label key={o.value} className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type={multi ? 'checkbox' : 'radio'}
                  name={`custom_${def.key}`}
                  value={o.value}
                  checked={on}
                  disabled={readOnly}
                  onChange={() => {
                    if (!multi) onChange(o.value);
                    else onChange(on ? selected.filter((x) => x !== o.value) : [...selected, o.value]);
                  }}
                  className="h-4 w-4 accent-[#0a0a0a]"
                />
                {lang === 'bn' && o.labelBn ? o.labelBn : o.label}
              </label>
            );
          })}
          {!multi && !def.required && selected[0] && !readOnly && (
            <button type="button" className="text-xs text-slate-500 underline" onClick={() => onChange(null)}>
              {t('Clear')}
            </button>
          )}
        </div>
      );
      break;
    }
    case 'boolean': {
      const on = value === true;
      control = (
        <button
          id={fieldId}
          type="button"
          role="switch"
          aria-checked={on}
          aria-describedby={describedBy}
          disabled={readOnly}
          onClick={() => onChange(!on)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white focus-visible:ring-offset-2 disabled:opacity-50 ${
            on ? 'bg-primary-600 dark:bg-white/60' : 'bg-slate-300 dark:bg-white/20'
          }`}
        >
          <span className="sr-only">{label}</span>
          <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
        </button>
      );
      break;
    }
    case 'file':
    case 'image':
      isGroup = true;
      control = readOnly ? (
        <ReadOnlyFiles value={value} single={def.type === 'image'} />
      ) : (
        <FilesField def={def} value={value} onChange={onChange} entity={entity} recordId={recordId} single={def.type === 'image'} />
      );
      break;
    case 'user':
    case 'record':
      control = (
        <RefPicker
          id={fieldId}
          target={def.type === 'user' ? 'USER' : def.config?.target ?? ''}
          value={value && typeof value === 'object' && !Array.isArray(value) ? (value as RefValue) : null}
          onChange={onChange}
          disabled={readOnly}
          describedBy={describedBy}
          invalid={!!error}
          placeholder={def.placeholder}
        />
      );
      break;
    case 'autoId':
      control = (
        <div className="input-field flex items-center gap-2 bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300" id={fieldId} aria-describedby={describedBy}>
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden />
          {str(value) || <span className="text-slate-400">{t('Assigned on save')}</span>}
        </div>
      );
      break;
    case 'formula': {
      const live = values ? previewFormula(def.config?.expression, values, def.validation?.decimals ?? 2) : typeof value === 'number' ? value : null;
      control = (
        <div className="input-field flex items-center gap-2 bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300" id={fieldId} aria-describedby={describedBy}>
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden />
          {live === null ? <span className="text-slate-400">—</span> : formatNumber(live)}
        </div>
      );
      break;
    }
    case 'text':
    default:
      control = (
        <input {...common} type="text" maxLength={def.validation?.maxLength ?? 1000} value={str(value)} onChange={(e) => onChange(e.target.value)} />
      );
  }

  return (
    <div className={`flex flex-col ${def.type === 'textarea' || def.type === 'file' || def.type === 'multiselect' ? 'md:col-span-2' : ''}`}>
      {isGroup ? (
        <span id={`${fieldId}-label`} className="field-label">
          {label}
          {def.required && <span className="text-red-600 dark:text-red-400 ml-0.5" aria-hidden>*</span>}
        </span>
      ) : (
        <label id={`${fieldId}-label`} htmlFor={fieldId} className="field-label">
          {label}
          {def.required && <span className="text-red-600 dark:text-red-400 ml-0.5" aria-hidden>*</span>}
        </label>
      )}
      {control}
      {error ? (
        <p id={errId} className="field-error" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : def.helpText || def.description ? (
        <p id={hintId} className="field-hint">
          {def.helpText || def.description}
        </p>
      ) : null}
    </div>
  );
};

/** Files/images shown as links (read-only forms and record views). */
export const ReadOnlyFiles: React.FC<{ value: unknown; single?: boolean }> = ({ value, single }) => {
  const t = useT();
  const ids = idsOf(value);
  const { files } = usePropertyFiles(ids);
  if (!ids.length) return <span className="text-slate-400">—</span>;
  if (single) {
    return (
      <FileLink href={fileOpenUrl(ids[0])} className="inline-block" aria-label={t('Open file')}>
        <AuthedImage src={fileOpenUrl(ids[0])} alt="" className="h-20 w-20 rounded-lg object-cover border border-slate-200 dark:border-white/10" />
      </FileLink>
    );
  }
  return (
    <ul className="space-y-1">
      {ids.map((id) => {
        const f = files.find((x) => x.id === id);
        return (
          <li key={id}>
            <FileLink href={fileOpenUrl(id)} className="text-sm text-primary-600 dark:text-slate-100 hover:underline break-all">
              {f?.originalName ?? t('Open file')}
            </FileLink>
          </li>
        );
      })}
    </ul>
  );
};


