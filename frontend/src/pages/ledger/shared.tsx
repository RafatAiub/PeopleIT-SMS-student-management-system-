import React from 'react';
import { formatCurrency, formatDate, useLocale } from '@/i18n';
import { useAuthStore } from '@/store/authStore';

/** Bangla twin when the dashboard is in Bangla and one exists. */
export function useBi() {
  const { lang } = useLocale();
  return React.useCallback((en: string | null | undefined, bn?: string | null) => (lang === 'bn' && bn ? bn : en ?? ''), [lang]);
}

export const Money: React.FC<{ value: number | null | undefined; className?: string }> = ({ value, className }) => (
  <span className={className ?? 'tabular-nums'}>{formatCurrency(value ?? 0, { decimals: Number.isInteger(value ?? 0) ? 0 : 2 })}</span>
);

/** A YYYY-MM-DD calendar day, formatted without a time-zone shift. */
export const fmtDay = (d: string | null | undefined) => (d ? formatDate(`${d.slice(0, 10)}T06:00:00Z`) : '—');

/** Today as YYYY-MM-DD in the browser's zone. */
export function todayDay(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;

export function useIsLedgerAdmin(): boolean {
  const role = useAuthStore((s) => s.user?.role);
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

/** "2026-03" → "Mar 2026" / "মার্চ ২০২৬" */
export function useMonthLabel() {
  const { lang } = useLocale();
  return React.useCallback(
    (m: string) => new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-15T00:00:00Z`)),
    [lang],
  );
}
