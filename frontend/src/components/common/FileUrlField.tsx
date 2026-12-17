import React, { useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { useT } from '@/i18n';
import type { FileDto } from '@/api/files.api';
import { absoluteFileUrl } from '@/api/files.api';
import { openPrivateFile } from '@/hooks/useAuthedFileUrl';
import FileUpload, { type FileUploadProps } from '@/components/common/FileUpload';
import AuthedImage from '@/components/common/AuthedImage';
import { isOwnFileUrl } from '@/lib/files.logic';

type Props = Omit<FileUploadProps, 'value' | 'onChange' | 'multiple' | 'linkValue' | 'onLinkChange'> & {
  /** The existing string column: `/api/v1/files/:id/open`, an old base64/data URL, or an external link. */
  value: string | null | undefined;
  onChange: (url: string) => void;
};

/**
 * Single-value adapter over FileUpload for the many forms that store one URL
 * string. Uploads store `file.url`; old base64 / external values keep showing.
 */
export default function FileUrlField({ value, onChange, ...rest }: Props) {
  const t = useT();
  const [dto, setDto] = useState<FileDto | null>(null);
  const v = value || '';
  const isLegacy = !!v && (v.startsWith('data:') || isOwnFileUrl(v));
  // PUBLIC files are stored with the absolute API URL so plain <img>/<a> consumers elsewhere work.
  const toStored = (u: string) => (rest.publicFiles ? new URL(absoluteFileUrl(u), window.location.origin).href : u);
  const fresh = dto && toStored(dto.url) === v ? [dto] : [];
  const showCurrent = isLegacy && !fresh.length;
  const isImg = v.startsWith('data:image') || (isOwnFileUrl(v) && rest.accept?.startsWith('image'));

  return (
    <div className="space-y-2">
      {showCurrent && (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-900/40">
          {isImg && <AuthedImage src={v} isPublic={rest.publicFiles} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
          <span className="min-w-0 flex-1 truncate text-sm text-slate-700 dark:text-slate-200">{t('Current file')}</span>
          {isOwnFileUrl(v) && (
            <button
              type="button" onClick={() => void openPrivateFile(v)} aria-label={t('Open file')} title={t('Open file')}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white dark:text-slate-300 dark:hover:bg-white/10"
            >
              <ExternalLink className="h-4 w-4" />
            </button>
          )}
          <button
            type="button" onClick={() => { setDto(null); onChange(''); }} aria-label={t('Remove file')} title={t('Remove file')}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a0a0a] dark:focus-visible:ring-white dark:text-slate-300 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {!showCurrent && (
        <FileUpload
          {...rest}
          multiple={false}
          value={fresh}
          onChange={(files) => { setDto(files[0] || null); onChange(files[0] ? toStored(files[0].url) : ''); }}
          linkValue={isLegacy ? '' : v}
          onLinkChange={(u) => { setDto(null); onChange(u); }}
        />
      )}
    </div>
  );
}

export { absoluteFileUrl };
