import React from 'react';
import { useT } from '@/i18n';
import FileUrlField from '@/components/common/FileUrlField';
import { ACCEPT_ALL, ACCEPT_IMAGES, isHttpUrl, type FilePurpose } from '@/lib/files.logic';

const ACCEPT_BY_TYPE: Record<string, string> = {
  VIDEO: 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov',
  IMAGE: ACCEPT_IMAGES,
  PDF: 'application/pdf,.pdf',
};

interface AttachmentFieldProps {
  resourceType: string;
  value: string;
  onChange: (url: string) => void;
  required?: boolean;
  label?: string;
  /** Storage purpose: lecture materials, assignments and student submissions use different rights. */
  purpose?: FilePurpose;
}

/**
 * T16: real file upload (up to 25 MB) with an "or paste a link" option for
 * videos / Drive / YouTube. LINK type stays a plain URL field.
 */
export default function AttachmentField({ resourceType, value, onChange, required, label = 'Attachment', purpose = 'lecture' }: AttachmentFieldProps) {
  const t = useT();

  if (resourceType === 'LINK') {
    const urlError = value.trim() && !isHttpUrl(value) ? t('Link must start with http:// or https://') : undefined;
    return (
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-400 uppercase tracking-wider">{t(label)} {t('Link')}</label>
        <input
          required={required}
          type="url"
          pattern="https?://.+"
          placeholder="https://drive.google.com/... or https://youtube.com/..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={urlError ? true : undefined}
          className="input-field min-h-[44px] placeholder:text-slate-400 dark:placeholder:text-slate-600"
        />
        {urlError ? (
          <p className="text-xs text-rose-700 dark:text-red-400">{urlError}</p>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('Paste a link to Google Drive, YouTube, OneDrive, or any hosted file (must start with https://).')}</p>
        )}
      </div>
    );
  }

  return (
    <FileUrlField
      label={t(label)}
      value={value}
      onChange={onChange}
      purpose={purpose}
      accept={ACCEPT_BY_TYPE[resourceType] || ACCEPT_ALL}
      allowLink
    />
  );
}
