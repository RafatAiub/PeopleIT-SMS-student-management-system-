import React from 'react';
import { Link } from 'react-router-dom';
import { useT } from '@/i18n';

/** Small "Terms · Privacy · Refunds" row for the footer of public pages. */
export function LegalFooterLinks({ className = '' }: { className?: string }) {
  const t = useT();
  const cls = 'hover:underline text-slate-600 dark:text-slate-400';
  return (
    <nav
      aria-label="Legal"
      className={`flex items-center justify-center gap-3 text-[11px] font-medium ${className}`}
    >
      <Link to="/terms" className={cls}>{t('Terms')}</Link>
      <span aria-hidden className="text-slate-300 dark:text-slate-600">·</span>
      <Link to="/privacy" className={cls}>{t('Privacy')}</Link>
      <span aria-hidden className="text-slate-300 dark:text-slate-600">·</span>
      <Link to="/refund" className={cls}>{t('Refunds')}</Link>
    </nav>
  );
}

/**
 * Required "I agree to the Terms and Privacy Policy" checkbox. The links open
 * in a new tab so the half-filled form is not lost. Frontend-only for now.
 */
export function ConsentCheckbox({
  checked,
  onChange,
  id = 'legal-consent',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  id?: string;
}) {
  const t = useT();
  const link = 'font-semibold text-blue-600 dark:text-blue-400 hover:underline';
  const parts = t('I agree to the {terms} and {privacy}').split(/(\{terms\}|\{privacy\})/);
  return (
    <label htmlFor={id} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
      <input
        id={id}
        type="checkbox"
        required
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 shrink-0 rounded border-slate-300 accent-[#c2550a]"
      />
      <span>
        {parts.map((p, i) =>
          p === '{terms}' ? (
            <Link key={i} to="/terms" target="_blank" rel="noopener noreferrer" className={link}>
              {t('Terms of Service')}
            </Link>
          ) : p === '{privacy}' ? (
            <Link key={i} to="/privacy" target="_blank" rel="noopener noreferrer" className={link}>
              {t('Privacy Policy')}
            </Link>
          ) : (
            <React.Fragment key={i}>{p}</React.Fragment>
          ),
        )}
      </span>
    </label>
  );
}
