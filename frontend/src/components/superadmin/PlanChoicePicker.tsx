// Pricing and plans (2026-12-19): the plan a super-admin picks for a new
// school, used by the application approval dialog and the Register wizard.
import React from 'react';
import type { PlanChoice } from '@/api/institutionApplication.api';
import { useT } from '@/i18n';

export const PLAN_OPTIONS: Array<{ value: PlanChoice; label: string; help: string }> = [
  { value: 'PAID_TRIAL', label: 'Paid, first month free', help: 'All features. Billing starts next month from the price list.' },
  { value: 'PAID', label: 'Paid from today', help: 'All features. This month is billed for the days left.' },
  { value: 'FREE', label: 'Free plan', help: 'Up to 50 students. Records, classes, attendance and notices only.' },
];

export const PlanChoicePicker: React.FC<{ value: PlanChoice; onChange: (v: PlanChoice) => void; name?: string }> = ({ value, onChange, name = 'planChoice' }) => {
  const t = useT();
  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">{t('Choose a plan')}</legend>
      {PLAN_OPTIONS.map((o) => (
        <label
          key={o.value}
          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
            value === o.value ? 'border-slate-900 dark:border-white bg-[#f3f3f3] dark:bg-white/5' : 'border-slate-200 dark:border-white/10'
          }`}
        >
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="mt-1 accent-[#0a0a0a]" />
          <span>
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-50">{t(o.label)}</span>
            <span className="block text-sm text-slate-500 dark:text-slate-400">{t(o.help)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
};
