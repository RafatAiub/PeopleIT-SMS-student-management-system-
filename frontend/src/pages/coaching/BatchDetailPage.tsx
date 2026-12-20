import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Archive, ArchiveRestore, FileText, Pencil, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { Badge, Button, Card, ErrorState, PageHeader, SkeletonRows, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { formatCurrency, formatDate, formatNumber, useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { useCan } from '@/hooks/usePermissions';
import { apiMessage, useBatch, useDeleteBatch, useDrop, useGenerateInvoices, useSaveBatch, type RosterRow } from './coaching.api';
import BatchFormModal from './BatchFormModal';
import EnrolDialog from './EnrolDialog';
import { SETUP_ROLES, SeatBadge, scheduleText } from './BatchesPage';

// =============================================================================
// Coaching → one batch (/coaching/batches/:id): details, seats, fee plan and
// the roster with each student's course-fee invoices.
// =============================================================================

const DESK_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT'];

const invoiceVariant = (s: string) => (s === 'PAID' ? 'success' : s === 'PARTIAL' ? 'info' : s === 'OVERDUE' ? 'danger' : 'neutral') as 'success' | 'info' | 'danger' | 'neutral';

const BatchDetailPage: React.FC = () => {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.user?.role) ?? '';
  const canEditRight = useCan('coaching', 'edit');
  const canCreateRight = useCan('coaching', 'create');
  const canDeleteRight = useCan('coaching', 'delete');
  const canSetup = SETUP_ROLES.includes(role) && canEditRight;
  const canDesk = DESK_ROLES.includes(role) && canCreateRight;
  const canDelete = (role === 'ADMIN' || role === 'SUPER_ADMIN') && canDeleteRight;
  const batch = useBatch(id);
  const save = useSaveBatch();
  const del = useDeleteBatch();
  const drop = useDrop();
  const gen = useGenerateInvoices();
  const [editOpen, setEditOpen] = React.useState(false);
  const [enrolOpen, setEnrolOpen] = React.useState(false);
  const [dropRow, setDropRow] = React.useState<RosterRow | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [showDropped, setShowDropped] = React.useState(false);

  if (batch.isLoading) return <SkeletonRows rows={6} />;
  if (batch.isError || !batch.data) return <ErrorState onRetry={() => batch.refetch()} />;
  const b = batch.data;
  const roster = b.roster.filter((r) => showDropped || r.status === 'ACTIVE');
  const droppedCount = b.roster.filter((r) => r.status === 'DROPPED').length;
  const expected = b.feeType === 'INSTALMENTS' ? b.instalments?.length ?? 0 : b.feeAmount > 0 ? 1 : 0;

  const runGen = (r: RosterRow) =>
    gen.mutate(r.enrolmentId, {
      onSuccess: (res) => toast.success(t('{n} invoices created', { n: formatNumber(res?.created?.length ?? 0) })),
      onError: (e) => toast.error(apiMessage(e, t('Could not create invoices.'))),
    });

  const toggleArchive = () =>
    save.mutate(
      { id: b.id, body: { isActive: !b.isActive } },
      { onSuccess: () => toast.success(t('Saved')), onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))) },
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title={b.name}
        description={b.course}
        breadcrumbs={[{ label: t('Batches'), to: '/coaching' }, { label: b.name }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {canSetup && <Button variant="secondary" leftIcon={<Pencil className="w-4 h-4" />} onClick={() => setEditOpen(true)}>{t('Edit')}</Button>}
            {canSetup && (
              <Button variant="secondary" leftIcon={b.isActive ? <Archive className="w-4 h-4" /> : <ArchiveRestore className="w-4 h-4" />} onClick={toggleArchive} isLoading={save.isPending}>
                {b.isActive ? t('Archive') : t('Restore')}
              </Button>
            )}
            {canDelete && b.roster.length === 0 && (
              <Button variant="danger-soft" leftIcon={<Trash2 className="w-4 h-4" />} onClick={() => setConfirmDelete(true)}>{t('Delete')}</Button>
            )}
            {canDesk && b.isActive && (
              <Button variant="brand" leftIcon={<UserPlus className="w-4 h-4" />} onClick={() => setEnrolOpen(true)} disabled={b.seatsLeft === 0}>
                {t('Enrol student')}
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('Batch')}</h2>
          <dl className="text-sm space-y-1.5">
            <div className="flex justify-between gap-2"><dt className="text-slate-500">{t('Teacher')}</dt><dd className="font-medium">{b.teacher?.name || t('No teacher yet')}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-slate-500">{t('Schedule')}</dt><dd className="font-medium text-right">{scheduleText(b, t) || '—'}</dd></div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">{t('Runs')}</dt>
              <dd className="font-medium">{b.startDate ? formatDate(b.startDate) : '—'} – {b.endDate ? formatDate(b.endDate) : '—'}</dd>
            </div>
            <div className="flex justify-between gap-2 items-center"><dt className="text-slate-500">{t('Seats')}</dt><dd><SeatBadge b={b} /></dd></div>
            {!b.isActive && <Badge variant="neutral">{t('Archived')}</Badge>}
          </dl>
        </Card>
        <Card className="p-4 space-y-2 lg:col-span-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('Fee plan')}</h2>
          <p className="text-sm">
            <span className="text-lg font-bold tabular-nums">{formatCurrency(b.feeAmount)}</span>{' '}
            <span className="text-slate-500">{b.feeType === 'INSTALMENTS' ? t('in {n} instalments', { n: formatNumber(b.instalments?.length ?? 0) }) : t('one-time, due on enrolment')}</span>
          </p>
          {b.feeType === 'INSTALMENTS' && (b.instalments ?? []).length > 0 && (
            <ol className="text-sm divide-y divide-slate-100 dark:divide-white/6">
              {(b.instalments ?? []).map((i, k) => (
                <li key={k} className="flex justify-between py-1.5 gap-2">
                  <span>{i.label}</span>
                  <span className="text-slate-500">{formatDate(i.dueDate)}</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(i.amount)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-xs text-slate-500">{t('Invoices appear on the Fees page; parents pay them like any other fee.')}</p>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('Students')} ({formatNumber(b.activeCount)})</h2>
          {droppedCount > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setShowDropped((v) => !v)}>
              {showDropped ? t('Hide students who left') : t('Show {n} who left', { n: formatNumber(droppedCount) })}
            </Button>
          )}
        </div>
        {roster.length === 0 ? (
          <EmptyState compact title={t('No students in this batch yet')} description={canDesk ? t('Use “Enrol student” to add the first one.') : undefined} />
        ) : (
          <Table>
            <TableHead>
              <TableHeaderCell>{t('Student')}</TableHeaderCell>
              <TableHeaderCell>{t('Enrolled')}</TableHeaderCell>
              <TableHeaderCell>{t('Course fee invoices')}</TableHeaderCell>
              <TableHeaderCell><span className="sr-only">{t('Actions')}</span></TableHeaderCell>
            </TableHead>
            <tbody>
              {roster.map((r) => (
                <TableRow key={r.enrolmentId}>
                  <TableCell>
                    <Link to={`/students/${r.studentId}`} className="font-semibold hover:underline">{r.name}</Link>
                    <span className="block text-xs text-slate-500">{r.studentCode}{r.phone ? ` · ${r.phone}` : ''}</span>
                    {r.status === 'DROPPED' && <Badge variant="neutral" className="mt-1">{t('Left')}</Badge>}
                  </TableCell>
                  <TableCell>{formatDate(r.enrolledAt)}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {r.invoices.length === 0 ? (
                        <span className="text-xs text-slate-500">{t('Not billed')}</span>
                      ) : (
                        r.invoices.map((i) => (
                          <Badge key={i.seq} variant={invoiceVariant(i.status)} title={`${i.invoiceNo ?? ''} · ${formatDate(i.dueDate)}`}>
                            {formatCurrency(i.amount)} · {t(i.status.charAt(0) + i.status.slice(1).toLowerCase())}
                          </Badge>
                        ))
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {canDesk && r.status === 'ACTIVE' && r.invoices.length < expected && (
                        <Button size="xs" variant="outline" leftIcon={<FileText className="w-3.5 h-3.5" />} onClick={() => runGen(r)} isLoading={gen.isPending && gen.variables === r.enrolmentId}>
                          {t('Create invoices')}
                        </Button>
                      )}
                      {canDesk && r.status === 'ACTIVE' && (
                        <Button size="xs" variant="ghost" leftIcon={<UserMinus className="w-3.5 h-3.5" />} onClick={() => setDropRow(r)}>
                          {t('Remove')}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      <BatchFormModal batch={b} open={editOpen} onClose={() => setEditOpen(false)} />
      <EnrolDialog batch={b} open={enrolOpen} onClose={() => setEnrolOpen(false)} />
      <ConfirmModal
        isOpen={!!dropRow}
        onCancel={() => setDropRow(null)}
        title={t('Remove from batch?')}
        message={t('{name} leaves this batch and frees a seat. Invoices already created stay on the Fees page; cancel them there if needed.', { name: dropRow?.name ?? '' })}
        confirmLabel={t('Remove')}
        variant="warning"
        isLoading={drop.isPending}
        onConfirm={() =>
          dropRow &&
          drop.mutate(dropRow.enrolmentId, {
            onSuccess: () => { toast.success(t('Removed from batch')); setDropRow(null); },
            onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
          })
        }
      />
      <ConfirmModal
        isOpen={confirmDelete}
        onCancel={() => setConfirmDelete(false)}
        title={t('Delete this batch?')}
        message={t('The batch has no students, so nothing else is affected.')}
        confirmLabel={t('Delete')}
        variant="danger"
        isLoading={del.isPending}
        onConfirm={() =>
          del.mutate(b.id, {
            onSuccess: () => { toast.success(t('Batch deleted')); navigate('/coaching'); },
            onError: (e) => toast.error(apiMessage(e, t('Could not delete.'))),
          })
        }
      />
    </div>
  );
};

export default BatchDetailPage;
