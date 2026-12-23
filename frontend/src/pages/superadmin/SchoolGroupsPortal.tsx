import React from 'react';
import toast from 'react-hot-toast';
import { Network, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Input, PageHeader, SkeletonRows, type BadgeVariant } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { formatDate, useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { useGroup, useGroupAdmin, useGroups, useInstitutionSearch, type SchoolStatus } from '@/pages/school-groups/schoolGroups.api';

// =============================================================================
// Super admin → School groups (/super-admin/school-groups).
// Create a group (a trust or chain), invite schools, add members by email.
// A school shares nothing until its own admin accepts in Settings.
// =============================================================================

const STATUS_BADGE: Record<SchoolStatus, BadgeVariant> = { INVITED: 'warning', ACCEPTED: 'success', DECLINED: 'neutral', LEFT: 'neutral' };
const STATUS_LABEL: Record<SchoolStatus, string> = { INVITED: 'Invited', ACCEPTED: 'Sharing', DECLINED: 'Declined', LEFT: 'Left' };

const errMsg = (e: unknown) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message;

const SchoolGroupsPortal: React.FC = () => {
  const t = useT();
  const groups = useGroups();
  const admin = useGroupAdmin();
  const [selected, setSelected] = React.useState<string | null>(null);
  const [newName, setNewName] = React.useState('');
  const list = groups.data ?? [];
  const activeId = list.some((g) => g.id === selected) ? selected : list[0]?.id ?? null;
  const group = useGroup(activeId);

  const [rename, setRename] = React.useState('');
  React.useEffect(() => setRename(group.data?.name ?? ''), [group.data?.name]);
  const [schoolQ, setSchoolQ] = React.useState('');
  const search = useInstitutionSearch(schoolQ);
  const [email, setEmail] = React.useState('');
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const fail = (e: unknown) => toast.error(errMsg(e) ? t(errMsg(e)!) : t('Could not save. Try again.'));

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) return;
    admin.create.mutate(newName.trim(), {
      onSuccess: (g) => {
        setNewName('');
        setSelected(g.id);
        toast.success(t('Group created'));
      },
      onError: fail,
    });
  };

  const g = group.data;
  const inGroup = new Set((g?.schools ?? []).filter((s) => s.status === 'INVITED' || s.status === 'ACCEPTED').map((s) => s.institutionId));

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title={t('School groups')}
        description={t('Group schools of one trust or chain. Members see summary numbers of the schools that accept, never student or staff records.')}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="space-y-4">
          <form onSubmit={create} className="flex gap-2 items-end">
            <Input label={t('New group')} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('e.g. Al-Huda Schools Trust')} containerClassName="flex-1" />
            <Button type="submit" isLoading={admin.create.isPending} disabled={newName.trim().length < 2}>
              <Plus className="w-4 h-4" /> {t('Create')}
            </Button>
          </form>
          {groups.isLoading ? (
            <SkeletonRows rows={3} />
          ) : groups.isError ? (
            <ErrorState onRetry={() => groups.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState compact icon={<Network className="w-6 h-6" />} title={t('No groups yet')} />
          ) : (
            <ul className="space-y-1">
              {list.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(x.id)}
                    className={cn(
                      'w-full text-left rounded-lg px-3 py-2 transition-colors',
                      x.id === activeId ? 'bg-slate-100 dark:bg-white/10' : 'hover:bg-slate-50 dark:hover:bg-white/5',
                    )}
                  >
                    <span className="block font-medium text-slate-900 dark:text-white">{x.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {t('{a} sharing · {i} invited · {m} members', { a: x.schools.ACCEPTED, i: x.schools.INVITED, m: x.members })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="lg:col-span-2 space-y-6">
          {!activeId ? null : group.isLoading ? (
            <SkeletonRows rows={5} />
          ) : group.isError || !g ? (
            <ErrorState onRetry={() => group.refetch()} />
          ) : (
            <>
              <Card className="flex flex-col sm:flex-row gap-3 sm:items-end">
                <Input label={t('Group name')} value={rename} onChange={(e) => setRename(e.target.value)} containerClassName="flex-1" />
                <Button
                  variant="secondary"
                  disabled={rename.trim().length < 2 || rename.trim() === g.name}
                  isLoading={admin.rename.isPending}
                  onClick={() => admin.rename.mutate({ id: g.id, name: rename.trim() }, { onSuccess: () => toast.success(t('Saved')), onError: fail })}
                >
                  {t('Save name')}
                </Button>
                <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="w-4 h-4" /> {t('Delete group')}
                </Button>
              </Card>

              <Card className="space-y-4">
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white">{t('Schools')}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t('A school is invited first. Its admin accepts or declines in Settings and can leave at any time.')}</p>
                </div>
                <div>
                  <Input label={t('Invite a school')} value={schoolQ} onChange={(e) => setSchoolQ(e.target.value)} placeholder={t('Search by school name')} />
                  {schoolQ.trim().length >= 2 && (
                    <ul className="mt-2 rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
                      {(search.data ?? []).length === 0 && <li className="px-3 py-2 text-sm text-slate-500">{search.isLoading ? t('Searching…') : t('No school found')}</li>}
                      {(search.data ?? []).map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2">
                          <span className="text-sm text-slate-800 dark:text-slate-100">{s.name}</span>
                          <Button
                            size="xs"
                            variant="secondary"
                            disabled={inGroup.has(s.id)}
                            onClick={() =>
                              admin.invite.mutate({ id: g.id, institutionId: s.id }, { onSuccess: () => { toast.success(t('School invited')); setSchoolQ(''); }, onError: fail })
                            }
                          >
                            {inGroup.has(s.id) ? t('Already in group') : t('Invite')}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {g.schools.length === 0 ? (
                  <p className="text-sm text-slate-500">{t('No schools yet')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-white/5">
                    {g.schools.map((s) => (
                      <li key={s.institutionId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div>
                          <span className="font-medium text-slate-900 dark:text-white">{s.name}</span>
                          <span className="ml-2 text-xs text-slate-500">{t('Invited {date}', { date: formatDate(s.invitedAt) })}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={STATUS_BADGE[s.status]}>{t(STATUS_LABEL[s.status])}</Badge>
                          {(s.status === 'DECLINED' || s.status === 'LEFT') && (
                            <Button size="xs" variant="secondary" onClick={() => admin.invite.mutate({ id: g.id, institutionId: s.institutionId }, { onSuccess: () => toast.success(t('School invited')), onError: fail })}>
                              {t('Invite again')}
                            </Button>
                          )}
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t('Remove {name}', { name: s.name })}
                            onClick={() => admin.removeSchool.mutate({ id: g.id, institutionId: s.institutionId }, { onSuccess: () => toast.success(t('School removed')), onError: fail })}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="space-y-4">
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white">{t('Members')}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t('Existing staff accounts (for example a trust chairman\'s login). They see the group dashboard; their own school is unaffected.')}</p>
                </div>
                <form
                  className="flex flex-col sm:flex-row gap-2 sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!email.trim()) return;
                    admin.addMember.mutate({ id: g.id, email: email.trim() }, { onSuccess: () => { setEmail(''); toast.success(t('Member added')); }, onError: fail });
                  }}
                >
                  <Input label={t('Email of an existing staff account')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} containerClassName="flex-1" />
                  <Button type="submit" variant="secondary" isLoading={admin.addMember.isPending} disabled={!email.trim()}>
                    <UserPlus className="w-4 h-4" /> {t('Add member')}
                  </Button>
                </form>
                {g.members.length === 0 ? (
                  <p className="text-sm text-slate-500">{t('No members yet')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-white/5">
                    {g.members.map((m) => (
                      <li key={m.userId} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <span className="font-medium text-slate-900 dark:text-white">{m.name}</span>
                          <span className="ml-2 text-xs text-slate-500 break-all">{m.email}{m.school ? ` · ${m.school}` : ''}</span>
                        </div>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={t('Remove {name}', { name: m.name })}
                          onClick={() => admin.removeMember.mutate({ id: g.id, userId: m.userId }, { onSuccess: () => toast.success(t('Member removed')), onError: fail })}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <ConfirmModal
                isOpen={confirmDelete}
                title={t('Delete {name}?', { name: g.name })}
                message={t('Members lose the group dashboard. Schools stop sharing. Nothing in any school is deleted.')}
                confirmLabel={t('Delete group')}
                variant="danger"
                isLoading={admin.remove.isPending}
                onConfirm={() =>
                  admin.remove.mutate(g.id, {
                    onSuccess: () => { setConfirmDelete(false); setSelected(null); toast.success(t('Group deleted')); },
                    onError: fail,
                  })
                }
                onCancel={() => setConfirmDelete(false)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SchoolGroupsPortal;
