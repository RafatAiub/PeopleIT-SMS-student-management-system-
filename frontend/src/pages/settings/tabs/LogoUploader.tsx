import React from 'react';
import { Building } from 'lucide-react';
import { useT } from '@/i18n';
import FileUrlField from '@/components/common/FileUrlField';
import AuthedImage from '@/components/common/AuthedImage';
import { ACCEPT_IMAGES } from '@/lib/files.logic';

/**
 * Shared by Institution profile and Branding. T16: uploads the logo as a
 * PUBLIC file (up to 25 MB) and stores its URL; old base64 / pasted URLs
 * still display and can be replaced.
 */
export const LogoUploader: React.FC<{ value: string; onChange: (url: string) => void }> = ({ value, onChange }) => {
  const t = useT();
  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row items-start gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="w-20 h-20 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
          {value ? (
            <AuthedImage
              src={value}
              isPublic
              alt={t('Logo preview')}
              className="w-full h-full object-contain p-2"
              fallback={<Building className="w-8 h-8 text-slate-400 dark:text-slate-500" />}
            />
          ) : (
            <Building className="w-8 h-8 text-slate-400 dark:text-slate-500" aria-hidden />
          )}
        </div>
        <div className="flex-1 w-full">
          <FileUrlField
            label={t('Institute logo')}
            value={value}
            onChange={onChange}
            purpose="logo"
            accept={ACCEPT_IMAGES}
            hint={t('PNG, JPG or WebP, up to 25 MB')}
            allowLink
            publicFiles
          />
        </div>
      </div>
    </div>
  );
};
