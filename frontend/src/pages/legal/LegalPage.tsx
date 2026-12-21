import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { LogoMark } from '../../components/common/LogoMark';
import { LanguageToggle } from '../public/LanguageToggle';
import { formatDate, useLocaleStore, useT } from '@/i18n';
import { LEGAL_DRAFT, LEGAL_LAST_UPDATED, type LegalKind } from './legalConfig';
import { legalEn } from './legalContent.en';
import { legalBn } from './legalContent.bn';
import { LegalFooterLinks } from './LegalLinks';

/** Public, no-login page that renders one legal document in the current language. */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const doc = (lang === 'bn' ? legalBn : legalEn)[kind];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-surface-900 px-4 py-14 sm:py-16 transition-colors duration-300">
      <LanguageToggle />

      <div className="relative z-10 mx-auto w-full max-w-3xl">
        <div className="text-center mb-6">
          <LogoMark className="w-12 h-12 mx-auto mb-3 shadow-lg" />
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
            {doc.title}
          </h1>
          <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('Last updated')}: {formatDate(LEGAL_LAST_UPDATED)}
          </p>
        </div>

        {LEGAL_DRAFT && (
          <div
            role="note"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-900"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <p className="text-sm font-semibold">{t('Draft: under legal review')}</p>
          </div>
        )}

        <article className="glass-card p-5 sm:p-8 text-slate-700 dark:text-slate-300 leading-relaxed text-[15px]">
          <p className="mb-6">{doc.intro}</p>
          {doc.sections.map((s) => (
            <section key={s.h} className="mb-6 last:mb-0">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{s.h}</h2>
              {s.p?.map((para, i) => (
                <p key={i} className="mb-2">{para}</p>
              ))}
              {s.ul && (
                <ul className="list-disc pl-5 space-y-1.5">
                  {s.ul.map((li, i) => (
                    <li key={i}>{li}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </article>

        <div className="mt-6 space-y-3 text-center">
          <LegalFooterLinks />
          <Link to="/login" className="inline-block text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
            {t('Back to Login')}
          </Link>
        </div>
      </div>
    </div>
  );
}

export const TermsPage = () => <LegalPage kind="terms" />;
export const PrivacyPage = () => <LegalPage kind="privacy" />;
export const RefundPage = () => <LegalPage kind="refund" />;
export const DeleteAccountPage = () => <LegalPage kind="deletion" />;
