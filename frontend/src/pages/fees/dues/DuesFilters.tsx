import React from 'react';
import { Search } from 'lucide-react';
import { Input, Select } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import type { FilterOptions } from './dues.api';
import { useBranches } from '@/components/saas/saas.api';
import { useMyPermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/authStore';

// Shared class / section / search filters for the dues screens.

export interface ClassFilterValue {
  classId: string;
  sectionId: string;
  search: string;
  /** T6 branch filter ('' = every branch the user may see). */
  branchId?: string;
}

/** T6: branches the user may filter by — every branch for admins, their own for a branch-limited user. */
export function useBranchFilterOptions(): { value: string; label: string }[] {
  const { lang } = useLocale();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const { data: allBranches } = useBranches({ status: 'all', enabled: isAdmin });
  const { data: myPerms } = useMyPermissions();
  return (isAdmin ? allBranches?.items ?? [] : myPerms?.branches ?? []).map((b) => ({ value: b.id, label: lang === 'bn' && b.nameBn ? b.nameBn : b.name }));
}

export const ClassSectionSearch: React.FC<{
  options?: FilterOptions;
  value: ClassFilterValue;
  onChange: (v: ClassFilterValue) => void;
  idPrefix: string;
  hideSearch?: boolean;
  /** T6: show the branch select (only when the user can see 2+ branches). */
  showBranch?: boolean;
}> = ({ options, value, onChange, idPrefix, hideSearch, showBranch }) => {
  const t = useT();
  const branches = useBranchFilterOptions();
  const sections = options?.classes.find((c) => c.id === value.classId)?.sections ?? [];
  return (
    <>
      {showBranch && branches.length > 1 && (
        <Select
          id={`${idPrefix}-branch`}
          label={t('Branch')}
          value={value.branchId ?? ''}
          onChange={(e) => onChange({ ...value, branchId: e.target.value })}
          options={[{ value: '', label: t('All branches') }, ...branches]}
        />
      )}
      <Select
        id={`${idPrefix}-class`}
        label={t('Class')}
        value={value.classId}
        onChange={(e) => onChange({ ...value, classId: e.target.value, sectionId: '' })}
        options={[{ value: '', label: t('All classes') }, ...(options?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))]}
      />
      <Select
        id={`${idPrefix}-section`}
        label={t('Section')}
        value={value.sectionId}
        disabled={!value.classId}
        onChange={(e) => onChange({ ...value, sectionId: e.target.value })}
        options={[{ value: '', label: t('All sections') }, ...sections.map((s) => ({ value: s.id, label: s.name }))]}
      />
      {!hideSearch && (
        <Input
          id={`${idPrefix}-search`}
          label={t('Search')}
          leftIcon={<Search className="w-4 h-4" />}
          placeholder={t('Name, ID or roll')}
          value={value.search}
          onChange={(e) => onChange({ ...value, search: e.target.value })}
        />
      )}
    </>
  );
};

/** Debounces a value (search boxes). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const h = setTimeout(() => setV(value), ms);
    return () => clearTimeout(h);
  }, [value, ms]);
  return v;
}

export const Pager: React.FC<{ page: number; pageSize: number; total: number; onPage: (p: number) => void }> = ({ page, pageSize, total, onPage }) => {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label={t('Pagination')} className="flex items-center justify-between gap-2 text-sm">
      <button type="button" className="btn-secondary px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 disabled:opacity-50 min-h-[36px]" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t('Previous')}
      </button>
      <span className="text-slate-600 dark:text-slate-300">{t('Page {p} of {n}', { p: page, n: pages })}</span>
      <button type="button" className="btn-secondary px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 disabled:opacity-50 min-h-[36px]" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t('Next')}
      </button>
    </nav>
  );
};
