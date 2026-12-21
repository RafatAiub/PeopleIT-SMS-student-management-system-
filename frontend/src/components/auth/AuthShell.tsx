import React from 'react';
import { Check, Languages } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LogoMark } from '../common/LogoMark';
import { useLocaleStore, useT } from '@/i18n';

// =============================================================================
// Shared frame for every unauthenticated page
// =============================================================================
// Sign in, sign up, email confirmation and password reset all sit in the same
// card so they read as one system — a signup page that looks like a different
// product is a real drop-off cause. Only the right-hand panel changes.
//
// 2026-12-21 redesign: the brand panel is plain ink in BOTH themes (the old
// primary-* gradient flipped to grey-white in dark mode and washed the text
// out). Its one "moment" is a Today card drawn like the real app, with a single
// red-pen tick as the signature. Every string goes through t() so the whole
// page switches language together.

interface AuthShellProps {
  children: React.ReactNode;
  /** Announced to screen readers even when the toast is not read aloud. */
  liveMessage?: string;
}

export function AuthShell({ children, liveMessage }: AuthShellProps) {
  const t = useT();
  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-slate-100 dark:bg-surface-950 p-4 sm:p-6 lg:p-10">
      <div role="alert" aria-live="assertive" className="sr-only">
        {liveMessage}
      </div>

      <LanguageSwitcher />

      {/* One bounded, centered card — not a full-bleed 50/50 split — so it
          stays balanced on wide screens. */}
      <div className="w-full max-w-5xl bg-white dark:bg-surface-900 rounded-2xl shadow-sm border border-slate-200 dark:border-white/10 overflow-hidden grid lg:grid-cols-2">
        <BrandPanel />

        <div className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-12 lg:py-12">
          <div className="w-full max-w-sm">
            {/* Wordmark only on small screens, where the brand panel is hidden. */}
            <Link
              to="/"
              aria-label={t('PeopleNIT SMS home')}
              className="lg:hidden mb-8 inline-flex items-center gap-2.5 rounded-lg"
            >
              <LogoMark className="w-9 h-9" />
              <span className="text-base font-semibold text-slate-900 dark:text-white">PeopleNIT SMS</span>
            </Link>

            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/** EN / বাংলা toggle, available before signing in on every auth screen. */
export function LanguageSwitcher() {
  const { lang, setLang } = useLocaleStore();
  const next = lang === 'en' ? 'bn' : 'en';
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-900 px-3 h-8 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20 transition-colors"
      aria-label={lang === 'en' ? 'বাংলায় দেখুন' : 'Switch to English'}
    >
      <Languages className="w-3.5 h-3.5" />
      {lang === 'en' ? 'বাংলা' : 'English'}
    </button>
  );
}

/** Brand panel — decorative, so hidden rather than stacked on mobile. */
function BrandPanel() {
  const t = useT();
  return (
    <div className="hidden lg:flex flex-col justify-between gap-10 bg-[#0a0a0a] text-white p-10 xl:p-12">
      <Link
        to="/"
        className="flex items-center gap-3 self-start rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        aria-label={t('PeopleNIT SMS home')}
      >
        <LogoMark className="w-9 h-9" />
        <span className="text-base font-semibold">PeopleNIT SMS</span>
      </Link>

      <div>
        <h1 className="font-display text-[28px] xl:text-[32px] leading-[1.15] font-medium text-white">
          {t('Attendance, fees and results for your school, in one place')}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-white/60 max-w-sm">
          {t('For schools, madrasas and coaching centres in Bangladesh, in English and Bangla.')}
        </p>

        <TodayCard />
      </div>

      <p className="text-xs text-white/40">
        © {new Date().getFullYear()} PeopleNIT SMS
      </p>
    </div>
  );
}

/**
 * A still of the principal's Today screen with sample numbers — shows what
 * the product does instead of decorating. The red tick is the page's only
 * red mark besides the logo (a teacher's red pen on the roll book).
 */
function TodayCard() {
  const t = useT();
  const present = 412;
  const total = 436;
  const pct = Math.round((present / total) * 100);
  return (
    <div aria-hidden="true" className="mt-8 rounded-xl border border-white/10 bg-white/[0.04] p-5">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium text-white">{t('Today')}</span>
        <span className="text-xs text-white/40">{t('Sample school')}</span>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-white/60">{t('Present')}</span>
          <span className="tabular-nums text-white">
            {present} <span className="text-white/40">/ {total}</span>
          </span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-white/10">
          <div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4">
        <div>
          <dt className="text-xs text-white/50">{t('Fees collected')}</dt>
          <dd className="mt-1 text-lg font-medium tabular-nums text-white">৳48,500</dd>
        </div>
        <div>
          <dt className="text-xs text-white/50">{t('Payments to approve')}</dt>
          <dd className="mt-1 text-lg font-medium tabular-nums text-white">6</dd>
        </div>
      </dl>

      <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-4 text-xs text-white/60">
        <Check className="w-4 h-4 text-[#e5241d]" strokeWidth={2.5} />
        {t('Class 8 roll call done, absent parents told by SMS')}
      </div>
    </div>
  );
}

/** Shared spinner for submit buttons across the auth pages. */
export function ButtonSpinner() {
  return (
    <svg
      className="animate-spin h-5 w-5"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}
