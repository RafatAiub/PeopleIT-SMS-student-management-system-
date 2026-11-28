import React from 'react';
import toast from 'react-hot-toast';
import { Lock, Pencil, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, ErrorState, Input, Modal, Select, SkeletonText, Textarea } from '@/components/ui';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { useLocale, useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { useModules } from '@/hooks/useModules';
import { isModuleOn } from '@/lib/modules';
import {
  ACTION_LABELS,
  FEATURES,
  RIGHT_ACTIONS,
  ROLE_LABELS,
  STAFF_ROLES,
  actionLabel,
  columnState,
  hasRight,
  isCellEditable,
  isExtra,
  rowState,
  sameRights,
  setColumn,
  setRow,
  toggleRight,
  type FeatureDefinition,
  type Rights,
  type TriState,
} from '@/lib/permissions';
import {
  apiError,
  useDeleteCustomRole,
  useResetRoleRights,
  useRolesOverview,
  useSaveCustomRole,
  useSaveRoleRights,
  type CustomRole,
} from './permissions.queries';

// =============================================================================
// Settings → Roles & permissions (T6, ADMIN). Pick a role on the left (or the
// top row on a phone), tick rights in the grid, Save. Built-in staff roles
// can be reset to their system default; custom roles are created from a
// built-in base role and assigned to users on the Users screen.
// =============================================================================

type Selection = { kind: 'admin' } | { kind: 'builtIn'; role: string } | { kind: 'custom'; id: string };

const roleName = (role: string, lang: 'en' | 'bn') => (ROLE_LABELS[role] ? ROLE_LABELS[role][lang] : role);

/** Native checkbox with a mixed state. Brand-coloured (#c2550a) tick. */
const TriCheckbox: React.FC<{ state: TriState; disabled?: boolean; label: string; onChange: (on: boolean) => void }> = ({ state, disabled, label, onChange }) => {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'some';
  }, [state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="h-5 w-5 cursor-pointer rounded accent-primary-600 disabled:cursor-not-allowed disabled:opacity-40"
      checked={state === 'all'}
      aria-checked={state === 'some' ? 'mixed' : state === 'all'}
      aria-label={label}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
};

const RightsGrid: React.FC<{
  rights: Rights;
  defaults: Rights;
  features: readonly FeatureDefinition[];
  readOnly?: boolean;
  onChange: (next: Rights) => void;
}> = ({ rights, defaults, features, readOnly, onChange }) => {
  const t = useT();
  const { lang } = useLocale();
  const actions = RIGHT_ACTIONS.filter((a) => features.some((f) => f.actions.includes(a)));

  return (
    <div className="relative max-h-[65vh] overflow-auto rounded-xl border border-slate-200 dark:border-white/8">
      <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
        <caption className="sr-only">{t('Rights per feature and action')}</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 top-0 z-30 bg-slate-50 dark:bg-surface-800 px-3 py-2 text-left font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-white/8"
            >
              {t('Feature')}
            </th>
            {actions.map((a) => {
              const state = columnState(rights, features, a, defaults);
              const head = ACTION_LABELS[a][lang === 'bn' ? 'bn' : 'en'];
              const label = `${t('Select all')}: ${head}`;
              return (
                <th
                  key={a}
                  scope="col"
                  className="sticky top-0 z-20 bg-slate-50 dark:bg-surface-800 px-2 py-2 text-center font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-white/8"
                >
                  <div className="flex flex-col items-center gap-1">
                    <span className="whitespace-nowrap">{head}</span>
                    {!readOnly && <TriCheckbox state={state} label={label} onChange={(on) => onChange(setColumn(rights, features, a, on, defaults))} />}
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {features.map((f) => {
            const primary = lang === 'bn' ? f.labelBn : f.label;
            const secondary = lang === 'bn' ? f.label : f.labelBn;
            return (
              <tr key={f.key} className="even:bg-slate-50/50 dark:even:bg-white/[0.02]">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-white dark:bg-surface-900 px-3 py-2 text-left font-normal border-b border-slate-100 dark:border-white/5 max-w-[11rem]"
                >
                  <div className="flex items-start gap-2">
                    {!readOnly && (
                      <span className="mt-0.5">
                        <TriCheckbox
                          state={rowState(rights, f, defaults)}
                          label={`${t('Select all')}: ${primary}`}
                          onChange={(on) => onChange(setRow(rights, f, on, defaults))}
                        />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block font-medium text-slate-900 dark:text-white">{primary}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{secondary}</span>
                    </span>
                  </div>
                </th>
                {actions.map((a) => {
                  if (!f.actions.includes(a)) {
                    return (
                      <td key={a} className="px-2 py-2 text-center text-slate-300 dark:text-slate-600 border-b border-slate-100 dark:border-white/5" aria-label={t('Not applicable')}>
                        —
                      </td>
                    );
                  }
                  const on = hasRight(rights, f.key, a);
                  const editable = !readOnly && isCellEditable(f, a, defaults);
                  const extra = isExtra(defaults, f.key, a, rights);
                  const cellLabel = `${primary}: ${actionLabel(f, a, lang === 'bn' ? 'bn' : 'en')}`;
                  return (
                    <td
                      key={a}
                      className={cn('px-2 py-2 text-center border-b border-slate-100 dark:border-white/5', extra && 'bg-amber-50 dark:bg-amber-500/10')}
                    >
                      <div className="flex flex-col items-center gap-0.5">
                        <input
                          type="checkbox"
                          className="h-5 w-5 cursor-pointer rounded accent-primary-600 disabled:cursor-not-allowed disabled:opacity-40"
                          checked={on}
                          disabled={!editable}
                          aria-label={cellLabel}
                          title={
                            !readOnly && !editable
                              ? t('Only administrators can have this right')
                              : f.actionLabels?.[a]
                                ? actionLabel(f, a, lang === 'bn' ? 'bn' : 'en')
                                : undefined
                          }
                          onChange={(e) => onChange(toggleRight(rights, f.key, a, e.target.checked))}
                        />
                        {f.actionLabels?.[a] && <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-400 max-w-[6rem]">{actionLabel(f, a, lang === 'bn' ? 'bn' : 'en')}</span>}
                        {extra && <span className="text-[10px] font-semibold text-amber-800 dark:text-amber-300">{t('Extra')}</span>}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

interface RoleForm {
  id?: string;
  name: string;
  nameBn: string;
  description: string;
  baseRole: string;
}

const PermissionsTab: React.FC = () => {
  const t = useT();
  const { lang } = useLocale();
  const L = lang === 'bn' ? 'bn' : 'en';
  const { data, isLoading, isError, refetch } = useRolesOverview();
  const { data: modulesData } = useModules();
  const saveBuiltIn = useSaveRoleRights();
  const resetBuiltIn = useResetRoleRights();
  const saveCustom = useSaveCustomRole();
  const deleteCustom = useDeleteCustomRole();

  const [selected, setSelected] = React.useState<Selection>({ kind: 'builtIn', role: 'TEACHER' });
  const [draft, setDraft] = React.useState<Rights | null>(null);
  const [form, setForm] = React.useState<RoleForm | null>(null);
  const [confirm, setConfirm] = React.useState<null | { kind: 'reset' | 'delete' }>(null);

  const features = React.useMemo(
    () => (FEATURES as readonly FeatureDefinition[]).filter((f) => isModuleOn(f.module, modulesData?.enabled)),
    [modulesData?.enabled],
  );

  const current = React.useMemo(() => {
    if (!data) return null;
    if (selected.kind === 'admin') return { title: roleName('ADMIN', L), rights: data.admin.rights, defaults: data.admin.rights, readOnly: true, userCount: null as number | null };
    if (selected.kind === 'builtIn') {
      const r = data.builtIn.find((x) => x.role === selected.role);
      return r ? { title: roleName(r.role, L), rights: r.rights, defaults: r.defaults, readOnly: false, userCount: r.userCount, builtIn: r } : null;
    }
    const c = data.custom.find((x) => x.id === selected.id);
    return c ? { title: L === 'bn' && c.nameBn ? c.nameBn : c.name, rights: c.rights, defaults: c.defaults, readOnly: false, userCount: c.userCount, custom: c } : null;
  }, [data, selected, L]);

  // A fresh draft whenever the selection or the saved grid changes.
  React.useEffect(() => setDraft(current ? current.rights : null), [current]);

  const dirty = !!current && !!draft && !current.readOnly && !sameRights(draft, current.rights);

  const select = (next: Selection) => {
    if (dirty && !window.confirm(t('Discard unsaved changes?'))) return;
    setSelected(next);
  };

  const onSave = () => {
    if (!draft || !current) return;
    const opts = {
      onSuccess: () => toast.success(t('Permissions saved')),
      onError: (e: unknown) => toast.error(apiError(e, t('Could not save permissions'))),
    };
    if (selected.kind === 'builtIn') saveBuiltIn.mutate({ role: selected.role, rights: draft }, opts);
    else if (selected.kind === 'custom') saveCustom.mutate({ id: selected.id, rights: draft }, opts);
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || form.name.trim().length < 2) return;
    saveCustom.mutate(
      { id: form.id, name: form.name.trim(), nameBn: form.nameBn.trim() || null, description: form.description.trim() || null, ...(form.id ? {} : { baseRole: form.baseRole }) },
      {
        onSuccess: (role: CustomRole) => {
          toast.success(form.id ? t('Role updated') : t('Role created'));
          setForm(null);
          setSelected({ kind: 'custom', id: role.id });
        },
        onError: (err) => toast.error(apiError(err, t('Could not save the role'))),
      },
    );
  };

  const runConfirm = () => {
    if (!confirm) return;
    const done = { onSettled: () => setConfirm(null), onError: (e: unknown) => toast.error(apiError(e, t('Something went wrong.'))) };
    if (confirm.kind === 'reset' && selected.kind === 'builtIn') {
      resetBuiltIn.mutate(selected.role, { ...done, onSuccess: () => toast.success(t('Reset to system default')) });
    } else if (confirm.kind === 'delete' && selected.kind === 'custom') {
      deleteCustom.mutate(selected.id, {
        ...done,
        onSuccess: () => {
          toast.success(t('Role deleted'));
          setSelected({ kind: 'builtIn', role: 'TEACHER' });
        },
      });
    }
  };

  if (isLoading) return <SkeletonText lines={10} />;
  if (isError || !data) return <ErrorState title={t('Could not load roles')} onRetry={() => refetch()} />;

  const chip = (active: boolean) =>
    cn(
      'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
      active
        ? 'border-primary-300 bg-primary-50 text-primary-800 dark:border-primary-500/30 dark:bg-primary-500/10 dark:text-primary-300'
        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-white/8 dark:text-slate-300 dark:hover:bg-white/5',
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="h-5 w-5 text-primary-700 dark:text-primary-400" aria-hidden />
            {t('Roles & permissions')}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {t('Choose what each staff role may see and do. The server enforces these rights; menus and buttons follow them.')}
          </p>
        </div>
        <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setForm({ name: '', nameBn: '', description: '', baseRole: 'TEACHER' })}>
          {t('New role')}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[14rem_1fr]">
        <nav aria-label={t('Roles')} className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('Built-in roles')}</p>
            <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              <li className="shrink-0 lg:shrink">
                <button type="button" className={chip(selected.kind === 'admin')} aria-current={selected.kind === 'admin'} onClick={() => select({ kind: 'admin' })}>
                  <span className="whitespace-nowrap">{roleName('ADMIN', L)}</span>
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-label={t('Locked')} />
                </button>
              </li>
              {data.builtIn.map((r) => (
                <li key={r.role} className="shrink-0 lg:shrink">
                  <button type="button" className={chip(selected.kind === 'builtIn' && selected.role === r.role)} aria-current={selected.kind === 'builtIn' && selected.role === r.role} onClick={() => select({ kind: 'builtIn', role: r.role })}>
                    <span className="whitespace-nowrap">{roleName(r.role, L)}</span>
                    {r.customized && <Badge variant="warning">{t('Edited')}</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('Custom roles')}</p>
            {data.custom.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('None yet. Create one, e.g. “Exam controller”.')}</p>
            ) : (
              <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
                {data.custom.map((c) => (
                  <li key={c.id} className="shrink-0 lg:shrink">
                    <button type="button" className={chip(selected.kind === 'custom' && selected.id === c.id)} aria-current={selected.kind === 'custom' && selected.id === c.id} onClick={() => select({ kind: 'custom', id: c.id })}>
                      <span className="min-w-0">
                        <span className="block truncate">{L === 'bn' && c.nameBn ? c.nameBn : c.name}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{roleName(c.baseRole, L)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </nav>

        <section aria-labelledby="perm-role-title" className="min-w-0 space-y-3">
          {current && draft ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 id="perm-role-title" className="font-bold text-slate-900 dark:text-white">
                    {current.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selected.kind === 'admin'
                      ? t('Administrators always have every right, so nobody can be locked out.')
                      : selected.kind === 'custom' && current.custom
                        ? t('Based on {role} · {n} users', { role: roleName(current.custom.baseRole, L), n: current.userCount ?? 0 })
                        : current.builtIn?.customized
                          ? t('Edited for your school · {n} users', { n: current.userCount ?? 0 })
                          : t('System default · {n} users', { n: current.userCount ?? 0 })}
                  </p>
                </div>
                {!current.readOnly && (
                  <div className="flex flex-wrap gap-2">
                    {selected.kind === 'builtIn' && current.builtIn?.customized && (
                      <Button size="sm" variant="secondary" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => setConfirm({ kind: 'reset' })}>
                        {t('Reset to system default')}
                      </Button>
                    )}
                    {selected.kind === 'custom' && current.custom && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Pencil className="h-4 w-4" />}
                          onClick={() =>
                            setForm({ id: current.custom!.id, name: current.custom!.name, nameBn: current.custom!.nameBn ?? '', description: current.custom!.description ?? '', baseRole: current.custom!.baseRole })
                          }
                        >
                          {t('Rename')}
                        </Button>
                        <Button size="sm" variant="danger-soft" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirm({ kind: 'delete' })}>
                          {t('Delete')}
                        </Button>
                      </>
                    )}
                    <Button size="sm" onClick={onSave} disabled={!dirty} isLoading={saveBuiltIn.isPending || saveCustom.isPending}>
                      {t('Save')}
                    </Button>
                  </div>
                )}
              </div>

              {!current.readOnly && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="mr-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t('Extra')}</span>
                  {t('= more than this role can do by default; it also opens the matching pages that only administrators could use. Staff & user management can only be reduced.')}
                </p>
              )}

              <RightsGrid rights={draft} defaults={current.defaults} features={features} readOnly={current.readOnly} onChange={setDraft} />

              {dirty && (
                <Alert tone="info" title={t('Unsaved changes')}>
                  {t('Press Save to apply. Changes take effect for signed-in users within a few seconds.')}
                </Alert>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">{t('Choose a role.')}</p>
          )}
        </section>
      </div>

      <Modal
        isOpen={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? t('Rename role') : t('New role')}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="custom-role-form" isLoading={saveCustom.isPending} disabled={!form || form.name.trim().length < 2}>
              {form?.id ? t('Save changes') : t('Create role')}
            </Button>
          </div>
        }
      >
        {form && (
          <form id="custom-role-form" onSubmit={submitForm} className="space-y-4" noValidate>
            <Input id="role-name" label={t('Role name (English)')} required value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Exam controller" />
            <Input id="role-name-bn" label={t('Role name (Bangla)')} value={form.nameBn} maxLength={80} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} placeholder="পরীক্ষা নিয়ন্ত্রক" />
            <Textarea id="role-desc" label={t('Description')} rows={2} maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            {!form.id && (
              <Select
                id="role-base"
                label={t('Based on')}
                helperText={t('The new role starts with this role’s rights and can be given to users who have this role.')}
                value={form.baseRole}
                onChange={(e) => setForm({ ...form, baseRole: e.target.value })}
                options={STAFF_ROLES.map((r) => ({ value: r, label: roleName(r, L) }))}
              />
            )}
          </form>
        )}
      </Modal>

      {confirm && (
        <ConfirmModal
          isOpen
          title={confirm.kind === 'reset' ? t('Reset {name} to the system default?', { name: current?.title ?? '' }) : t('Delete {name}?', { name: current?.title ?? '' })}
          message={
            confirm.kind === 'reset'
              ? t('The role goes back to exactly what it could do before any changes.')
              : t('Users with this role go back to their base role’s rights.')
          }
          confirmLabel={confirm.kind === 'reset' ? t('Reset') : t('Delete')}
          variant={confirm.kind === 'delete' ? 'danger' : 'warning'}
          isLoading={resetBuiltIn.isPending || deleteCustom.isPending}
          onConfirm={runConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
};

export default PermissionsTab;
