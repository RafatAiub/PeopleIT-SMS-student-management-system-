import React from 'react';
import toast from 'react-hot-toast';
import { KeyRound } from 'lucide-react';
import { Button, Select, SkeletonText } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { useBranches } from '@/components/saas/saas.api';
import { ROLE_LABELS, isStaffRole } from '@/lib/permissions';
import { apiError, useRolesOverview, useSaveUserAccess, useUserAccess } from './permissions.queries';

// =============================================================================
// T6 — "Access" block on the user edit drawer (ADMIN): an optional custom role
// (only roles based on this user's role) and the branches the user is limited
// to (none ticked ⇒ every branch). Saved on its own with "Save access".
// =============================================================================

const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

export const UserAccessSection: React.FC<{ userId: string; role: string }> = ({ userId, role }) => {
  const t = useT();
  const { lang } = useLocale();
  const L = lang === 'bn' ? 'bn' : 'en';
  const staff = isStaffRole(role);
  const access = useUserAccess(staff ? userId : undefined);
  const roles = useRolesOverview(staff);
  const branches = useBranches({ status: 'all', enabled: staff });
  const save = useSaveUserAccess();

  const [customRoleId, setCustomRoleId] = React.useState<string>('');
  const [branchIds, setBranchIds] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (access.data) {
      setCustomRoleId(access.data.customRoleId ?? '');
      setBranchIds(access.data.branchIds);
    }
  }, [access.data]);

  if (!staff) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {role === 'ADMIN' ? t('Administrators always have every right and see every branch.') : t('Students and guardians keep their own fixed access.')}
      </p>
    );
  }
  if (access.isLoading || roles.isLoading) return <SkeletonText lines={4} />;

  const options = (roles.data?.custom ?? []).filter((c) => c.baseRole === role);
  const branchList = branches.data?.items ?? [];
  const dirty = !!access.data && ((access.data.customRoleId ?? '') !== customRoleId || !sameSet(access.data.branchIds, branchIds));

  const toggleBranch = (id: string, on: boolean) => setBranchIds((cur) => (on ? [...new Set([...cur, id])] : cur.filter((b) => b !== id)));

  const onSave = () =>
    save.mutate(
      { userId, customRoleId: customRoleId || null, branchIds },
      {
        onSuccess: () => toast.success(t('Access updated')),
        onError: (e) => toast.error(apiError(e, t('Could not update access'))),
      },
    );

  return (
    <section aria-labelledby={`access-${userId}`} className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-white/8">
      <h3 id={`access-${userId}`} className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
        <KeyRound className="h-4 w-4 text-primary-700 dark:text-primary-400" aria-hidden />
        {t('Access')}
      </h3>

      <Select
        id={`custom-role-${userId}`}
        label={t('Custom role')}
        helperText={
          options.length
            ? t('Its rights replace the {role} rights for this user.', { role: ROLE_LABELS[role]?.[L] ?? role })
            : t('No custom roles based on {role} yet. Create one in Settings → Roles & permissions.', { role: ROLE_LABELS[role]?.[L] ?? role })
        }
        value={customRoleId}
        onChange={(e) => setCustomRoleId(e.target.value)}
        options={[
          { value: '', label: t('None (use the {role} rights)', { role: ROLE_LABELS[role]?.[L] ?? role }) },
          ...options.map((c) => ({ value: c.id, label: L === 'bn' && c.nameBn ? c.nameBn : c.name })),
        ]}
      />

      <fieldset>
        <legend className="text-sm font-medium text-slate-700 dark:text-slate-200">{t('Branches')}</legend>
        <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
          {t('Tick branches to limit this user to them. Leave all unticked to allow every branch.')}
        </p>
        {branchList.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('Your school has no branches yet (Settings → Branches).')}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {branchList.map((b) => {
              const id = `ub-${userId}-${b.id}`;
              return (
                <li key={b.id}>
                  <label htmlFor={id} className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-white/8">
                    <input
                      id={id}
                      type="checkbox"
                      className="h-5 w-5 rounded accent-primary-600"
                      checked={branchIds.includes(b.id)}
                      onChange={(e) => toggleBranch(b.id, e.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-slate-900 dark:text-white">{L === 'bn' && b.nameBn ? b.nameBn : b.name}</span>
                      {!b.isActive && <span className="text-xs text-slate-500">{t('Inactive')}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300" aria-live="polite">
          {branchIds.length === 0 ? t('Sees every branch.') : t('Limited to {n} branches.', { n: branchIds.length })}
        </p>
      </fieldset>

      <div className="flex justify-end">
        <Button type="button" size="sm" onClick={onSave} disabled={!dirty} isLoading={save.isPending}>
          {t('Save access')}
        </Button>
      </div>
    </section>
  );
};

export default UserAccessSection;
