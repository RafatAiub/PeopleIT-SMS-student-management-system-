import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Camera, File as FileIcon, FileArchive, FileSpreadsheet, FileText, Film, Image as ImageIcon, Link2, Music, Presentation, RotateCcw, UploadCloud, X,
} from 'lucide-react';
import { useT, useLocaleStore } from '@/i18n';
import { useFileUpload, isUploadCancelled } from '@/hooks/useFileUpload';
import type { FileDto } from '@/api/files.api';
import AuthedImage from '@/components/common/AuthedImage';
import {
  ACCEPT_ALL, FILE_ERROR_TEXT, compressionPlan, formatSaving, ICON_BY_KIND, MAX_FILE_BYTES, fileKind, formatFileSize, isHttpUrl, isImageFile, validateFile, type FilePurpose,
} from '@/lib/files.logic';

const ICONS = { Image: ImageIcon, FileText, FileSpreadsheet, Presentation, Music, Film, FileArchive, File: FileIcon } as const;

export function KindIcon({ name, contentType, className = 'w-5 h-5' }: { name: string; contentType?: string; className?: string }) {
  const Icon = ICONS[ICON_BY_KIND[fileKind(name, contentType)]];
  return <Icon className={className} aria-hidden />;
}

export interface FileUploadProps {
  value: FileDto[];
  onChange: (files: FileDto[]) => void;
  purpose: FilePurpose;
  entityType?: string;
  entityId?: string;
  /** Document category stored with each upload (DocumentsPanel). */
  category?: string;
  multiple?: boolean;
  /** `accept` attribute. Defaults to every allowed type. Use ACCEPT_IMAGES for photo-only fields. */
  accept?: string;
  /** Mobile: open the camera directly (images). */
  capture?: boolean;
  label?: string;
  hint?: string;
  disabled?: boolean;
  /** Show an "or paste a link" toggle (e.g. YouTube). Link text lives in linkValue/onLinkChange. */
  allowLink?: boolean;
  linkValue?: string;
  onLinkChange?: (url: string) => void;
  /** PUBLIC purposes (website, logo, event) display previews without a blob fetch. */
  publicFiles?: boolean;
}

interface Pending {
  key: string;
  file: File;
  attempt: number;
}

function UploadRow({
  pending, purpose, entityType, entityId, category, onDone, onDismiss, onRetry,
}: {
  pending: Pending; purpose: FilePurpose; entityType?: string; entityId?: string; category?: string; publicFiles?: boolean;
  onDone: (key: string, dto: FileDto) => void; onDismiss: (key: string) => void; onRetry: (key: string) => void;
}) {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const { upload, progress, status, error, cancel, saving } = useFileUpload({ purpose, entityType, entityId, category });
  const started = useRef<number>(-1);
  // Create and revoke the preview URL in the same effect, so a StrictMode remount
  // does not leave the <img> pointing at a revoked blob: URL.
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!isImageFile(pending.file.name, pending.file.type) || /heic/i.test(pending.file.name)) { setPreview(null); return; }
    const url = URL.createObjectURL(pending.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pending.file]);

  useEffect(() => {
    if (started.current === pending.attempt) return;
    started.current = pending.attempt;
    upload(pending.file)
      .then((dto) => onDone(pending.key, dto))
      .catch((e) => { if (isUploadCancelled(e)) onDismiss(pending.key); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending.attempt]);

  const failed = status === 'error';
  return (
    <li className={`flex items-center gap-3 rounded-xl border p-3 ${failed ? 'border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10' : 'border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/40'}`}>
      <Thumb preview={preview} name={pending.file.name} type={pending.file.type} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{pending.file.name}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {saving ? (
            <span title={t('Image made smaller before upload')}>{t('Compressed')}: {formatSaving(saving.from, saving.to, lang)}</span>
          ) : formatFileSize(pending.file.size, lang)}
        </p>
        {failed ? (
          <p role="alert" className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">{error}</p>
        ) : (
          <div className="mt-1.5 flex items-center gap-2">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
              role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={t('Uploading')}
            >
              <div className="h-full bg-primary-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
            <span className="w-10 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{lang === 'bn' ? toBn(progress) : progress}%</span>
          </div>
        )}
      </div>
      {failed && (
        <button type="button" onClick={() => onRetry(pending.key)} className={ICON_BTN} aria-label={t('Retry')} title={t('Retry')}>
          <RotateCcw className="h-4 w-4" />
        </button>
      )}
      <button
        type="button"
        onClick={() => { if (failed) onDismiss(pending.key); else cancel(); }}
        className={ICON_BTN}
        aria-label={failed ? t('Remove') : t('Cancel upload')}
        title={failed ? t('Remove') : t('Cancel upload')}
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}

const ICON_BTN =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white dark:text-slate-300 dark:hover:bg-white/10';

function toBn(n: number): string {
  return String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
}

function Thumb({ preview, name, type, src, isPublic }: { preview?: string | null; name: string; type?: string; src?: string; isPublic?: boolean }) {
  const box = 'flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-300';
  const icon = <span className={box}><KindIcon name={name} contentType={type} /></span>;
  if (preview) return <img src={preview} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />;
  if (src && isImageFile(name, type)) {
    return <AuthedImage src={src} isPublic={isPublic} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" fallback={icon} />;
  }
  return icon;
}

export default function FileUpload({
  value, onChange, purpose, entityType, entityId, category, multiple = false, accept = ACCEPT_ALL, capture = false, label, hint, disabled = false,
  allowLink = false, linkValue = '', onLinkChange, publicFiles = false,
}: FileUploadProps) {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const uid = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<'file' | 'link'>(allowLink && linkValue && !value.length ? 'link' : 'file');
  const valueRef = useRef(value);
  valueRef.current = value;
  const counter = useRef(0);

  const addFiles = useCallback((list: FileList | File[] | null) => {
    if (!list || disabled) return;
    const files = Array.from(list);
    const ok: Pending[] = [];
    const bad: string[] = [];
    for (const f of multiple ? files : files.slice(0, 1)) {
      let code = validateFile(f, MAX_FILE_BYTES);
      // Big photos are compressed in the browser first; the size is re-checked after that.
      if (code === 'too_large' && compressionPlan(f, purpose, true)) code = null;
      if (code) bad.push(`${f.name}: ${t(FILE_ERROR_TEXT[code])}`);
      else { counter.current += 1; ok.push({ key: `${Date.now()}-${counter.current}`, file: f, attempt: 0 }); }
    }
    setRejected(bad);
    if (ok.length) {
      if (!multiple) onChange([]);
      setPending((p) => (multiple ? [...p, ...ok] : ok));
    }
  }, [disabled, multiple, onChange, t, purpose]);

  const onDone = useCallback((key: string, dto: FileDto) => {
    setPending((p) => p.filter((x) => x.key !== key));
    onChange(multiple ? [...valueRef.current, dto] : [dto]);
    if (!multiple && onLinkChange) onLinkChange('');
  }, [multiple, onChange, onLinkChange]);
  const dismiss = useCallback((key: string) => setPending((p) => p.filter((x) => x.key !== key)), []);
  const retry = useCallback((key: string) => setPending((p) => p.map((x) => (x.key === key ? { ...x, attempt: x.attempt + 1 } : x))), []);

  const busy = pending.length > 0;
  const showDrop = multiple || (!value.length && !busy);
  const linkError = linkValue.trim() && !isHttpUrl(linkValue) ? t('Link must start with http:// or https://') : '';

  return (
    <div className="space-y-2">
      {label && <label id={`${uid}-label`} className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-400">{label}</label>}

      {allowLink && (
        <div role="group" aria-label={label || t('Attachment')} className="inline-flex rounded-lg border border-slate-300 p-0.5 dark:border-white/15">
          {(['file', 'link'] as const).map((m) => (
            <button
              key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white ${mode === m ? 'bg-primary-600 dark:bg-white/20 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'}`}
            >
              {m === 'file' ? <UploadCloud className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
              {m === 'file' ? t('Upload a file') : t('Or paste a link')}
            </button>
          ))}
        </div>
      )}

      {mode === 'link' && allowLink ? (
        <div>
          <input
            type="url" inputMode="url" value={linkValue} disabled={disabled}
            onChange={(e) => onLinkChange?.(e.target.value)}
            placeholder="https://drive.google.com/... or https://youtube.com/..."
            aria-invalid={linkError ? true : undefined} aria-label={t('Link')}
            className="input-field min-h-[44px] placeholder:text-slate-400 dark:placeholder:text-slate-600"
          />
          {linkError
            ? <p className="mt-1 text-xs text-rose-700 dark:text-red-400">{linkError}</p>
            : <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Paste a link to Google Drive, YouTube, OneDrive, or any hosted file (must start with https://).')}</p>}
        </div>
      ) : (
        <>
          <input
            ref={inputRef} id={`${uid}-input`} type="file" className="sr-only" tabIndex={-1} accept={accept} multiple={multiple} disabled={disabled}
            {...(capture ? { capture: 'environment' as const } : {})}
            onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
          />

          {showDrop && (
            <div
              role="button" tabIndex={disabled ? -1 : 0} aria-disabled={disabled} aria-labelledby={label ? `${uid}-label` : undefined}
              aria-label={label ? undefined : t('Choose a file to upload')}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
              onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
              className={`flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-4 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white focus-visible:ring-offset-2 ${disabled ? 'cursor-not-allowed opacity-60' : ''} ${dragging ? 'border-[#0a0a0a] bg-slate-50 dark:bg-white/6' : 'border-slate-300 bg-slate-50 hover:border-[#0a0a0a] dark:border-white/15 dark:bg-slate-900/30'}`}
            >
              <UploadCloud className="h-6 w-6 text-slate-500" aria-hidden />
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t('Drag a file here, or tap to choose')}</span>
              <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                {capture && <Camera className="h-3 w-3" aria-hidden />}
                {hint || t('Up to {size}', { size: formatFileSize(MAX_FILE_BYTES, lang) })}
              </span>
            </div>
          )}

          {(value.length > 0 || busy) && (
            <ul className="space-y-2" aria-live="polite">
              {value.map((f) => (
                <li key={f.id} className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                  <Thumb name={f.originalName} type={f.contentType} src={f.url} isPublic={publicFiles || f.visibility === 'PUBLIC'} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{f.originalName}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{formatFileSize(f.size, lang)}</p>
                  </div>
                  {!disabled && (
                    <>
                      {!multiple && (
                        <button type="button" onClick={() => inputRef.current?.click()} className={ICON_BTN} aria-label={t('Replace file')} title={t('Replace file')}>
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                      <button type="button" onClick={() => onChange(value.filter((v) => v.id !== f.id))} className={ICON_BTN} aria-label={t('Remove file')} title={t('Remove file')}>
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </li>
              ))}
              {pending.map((p) => (
                <UploadRow
                  key={`${p.key}-${p.attempt}`} pending={p} purpose={purpose} entityType={entityType} entityId={entityId} category={category}
                  publicFiles={publicFiles} onDone={onDone} onDismiss={dismiss} onRetry={retry}
                />
              ))}
            </ul>
          )}

          {rejected.length > 0 && (
            <ul role="alert" className="space-y-0.5">
              {rejected.map((r) => <li key={r} className="text-xs font-medium text-rose-700 dark:text-red-400">{r}</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
