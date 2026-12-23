import React, { useState } from 'react';
import { FileText, ImageOff } from 'lucide-react';
import AuthedImage from '../../../components/common/AuthedImage';
import FileLink from '../../../components/common/FileLink';
import { Button, Modal } from '../../../components/ui';
import { useT } from '../../../i18n';
import type { FeeSubmission } from './feeManualPay.api';

type Shot = NonNullable<FeeSubmission['screenshot']>;

// trx-receipt: the parent's payment screenshot in the approvals list. Images
// show a small thumbnail that opens a larger preview; a PDF opens in a new tab.
export const ReceiptThumb: React.FC<{ shot: Shot; label: string }> = ({ shot, label }) => {
  const t = useT();
  const [open, setOpen] = useState(false);

  if (!shot.contentType.startsWith('image/')) {
    return (
      <FileLink
        href={shot.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
      >
        <FileText className="w-4 h-4" aria-hidden="true" />
        {t('Payment screenshot (PDF)')}
      </FileLink>
    );
  }

  const broken = (
    <span className="flex w-full h-full items-center justify-center bg-slate-100 dark:bg-white/5 text-slate-400">
      <ImageOff className="w-5 h-5" aria-hidden="true" />
    </span>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-16 h-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 dark:border-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-white"
        aria-label={t('Open payment screenshot')}
        title={t('Open payment screenshot')}
      >
        <AuthedImage src={shot.url} alt="" className="w-full h-full object-cover" fallback={broken} />
      </button>
      {open && (
        <Modal
          isOpen
          onClose={() => setOpen(false)}
          size="lg"
          title={t('Payment screenshot')}
          description={label}
          footer={
            <div className="flex justify-end gap-2">
              <FileLink
                href={shot.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 underline"
              >
                {t('Open full size')}
              </FileLink>
              <Button variant="secondary" onClick={() => setOpen(false)}>{t('Close')}</Button>
            </div>
          }
        >
          <AuthedImage
            src={shot.url}
            alt={t('Payment screenshot')}
            className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain"
            fallback={<p className="text-sm text-slate-600 dark:text-slate-400">{t('Could not open this file.')}</p>}
          />
        </Modal>
      )}
    </>
  );
};
