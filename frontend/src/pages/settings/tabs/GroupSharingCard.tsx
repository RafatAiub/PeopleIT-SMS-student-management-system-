import React from 'react';
import toast from 'react-hot-toast';
import { Network } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { formatDate, useT } from '@/i18n';
import { useInvitations, useRespond, type Invitation } from '@/pages/school-groups/schoolGroups.api';

// =============================================================================
// Settings → Institution profile (ADMIN only): school group invitations.
// "Share summary numbers with group X?" — accept or decline; leave later.
// Nothing is shared until the admin accepts; leaving stops sharing at once.
// Renders nothing when the school has no invitation or group.
// =============================================================================

type Action = 'accept' | 'decline' | 'leave';

export const GroupSharingCard: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const t = useT();
  const q = useInvitations(enabled);
  const respond = useRespond();
  const [confirm, setConfirm] = React.useState<{ inv: Invitation; action: Action } | null>(null);
  const rows = q.data ?? [];
  if (!enabled || rows.length === 0) return null;

  const run = (inv: Invitation, action: Action) =>
    respond.mutate(
      { groupId: inv.groupId, action },
      {
        onSuccess: () => {
          setConfirm(null);
          toast.success(
            action === 'accept' ? t('Your school now shares summary numbers with {name}', { name: inv.name })
              : action === 'decline' ? t('Invitation declined')
                : t('Your school left {name}. Nothing is shared any more.', { name: inv.name }),
          );
        },
        onError: (e: unknown) => {
          const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
          toast.error(msg ? t(msg) : t('Could not save. Try again.'));
        },
      },
    );

  return (
    <section className="mb-6 space-y-3" aria-labelledby="group-sharing-title">
      <h3 id="group-sharing-title" className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
        <Network className="w-4.5 h-4.5" /> {t('School groups')}
      </h3>
      {rows.map((inv) => (
        <div key={inv.groupId} className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-slate-900 dark:text-white">
              {inv.status === 'INVITED' ? t('Share summary numbers with {name}?', { name: inv.name }) : inv.name}
            </p>
            {inv.status === 'ACCEPTED' ? (
              <Badge variant="success">{t('Sharing since {date}', { date: formatDate(inv.respondedAt) })}</Badge>
            ) : (
              <Badge variant="warning">{t('Invited {date}', { date: formatDate(inv.invitedAt) })}</Badge>
            )}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t('Shared: total students, staff, today\'s attendance %, fees collected, outstanding and overdue, admissions. Never names, phone numbers or any student or staff record. You can leave at any time.')}
          </p>
          {inv.members.length > 0 && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <span className="font-medium">{t('Who sees the numbers')}: </span>
              {inv.members.map((m) => (m.school ? `${m.name} (${m.school})` : m.name)).join(', ')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {inv.status === 'INVITED' ? (
              <>
                <Button size="sm" onClick={() => setConfirm({ inv, action: 'accept' })} disabled={respond.isPending}>
                  {t('Accept and share')}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => run(inv, 'decline')} isLoading={respond.isPending && confirm === null}>
                  {t('Decline')}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="danger" onClick={() => setConfirm({ inv, action: 'leave' })}>
                {t('Leave group')}
              </Button>
            )}
          </div>
        </div>
      ))}

      <ConfirmModal
        isOpen={!!confirm}
        title={confirm?.action === 'leave' ? t('Leave {name}?', { name: confirm?.inv.name ?? '' }) : t('Share numbers with {name}?', { name: confirm?.inv.name ?? '' })}
        message={
          confirm?.action === 'leave'
            ? t('Group members stop seeing your school\'s numbers right away. The group can invite you again later.')
            : t('Group members will see your school\'s summary numbers (counts and money totals). You can leave at any time.')
        }
        confirmLabel={confirm?.action === 'leave' ? t('Leave group') : t('Accept and share')}
        variant={confirm?.action === 'leave' ? 'danger' : 'info'}
        isLoading={respond.isPending}
        onConfirm={() => confirm && run(confirm.inv, confirm.action)}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
};

export default GroupSharingCard;
