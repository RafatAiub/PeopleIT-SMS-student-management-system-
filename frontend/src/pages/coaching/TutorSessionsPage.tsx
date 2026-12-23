import React from 'react';
import toast from 'react-hot-toast';
import { CalendarClock, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Badge, Button, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows, Table, TableCell, TableHead, TableHeaderCell, TableRow, Tabs, Textarea } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { SESSION_BADGE, SESSION_LABEL, hoursText } from './PayoutStatement';
import { formatNumber, useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import {
  apiMessage,
  thisMonth,
  useApproveSession,
  useDeleteSession,
  useRejectSession,
  useSaveSession,
  useSessions,
  useTutorOptions,
  type TutorSession,
} from './tutorPayouts.api';

// =============================================================================
// Coaching → Tutor sessions (/coaching/sessions). Tutors record the classes
// they ran; the office approves or rejects them. Only approved sessions count
// towards per-session and per-hour pay.
// =============================================================================

const SessionForm: React.FC<{ open: boolean; onClose: () => void; editing: TutorSession | null }> = ({ open, onClose, editing }) => {
  const t = useT();
  const opts = useTutorOptions();
  const save = useSaveSession();
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = React.useState({ batchId: '', tutorUserId: '', date: today, startTime: '', endTime: '', topic: '', note: '' });
  const canManage = !!opts.data?.canManage;

  React.useEffect(() => {
    if (!open) return;
    setF(
      editing
        ? { batchId: editing.batchId, tutorUserId: editing.tutorUserId, date: editing.date, startTime: editing.startTime, endTime: editing.endTime, topic: editing.topic ?? '', note: editing.note ?? '' }
        : { batchId: '', tutorUserId: '', date: today, startTime: '', endTime: '', topic: '', note: '' },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);

  const pickBatch = (batchId: string) => {
    const b = opts.data?.batches.find((x) => x.id === batchId);
    setF((p) => ({ ...p, batchId, startTime: p.startTime || b?.startTime || '', endTime: p.endTime || b?.endTime || '', tutorUserId: p.tutorUserId || b?.teacherId || '' }));
  };

  const valid = f.batchId && f.date && f.startTime && f.endTime && f.endTime > f.startTime;
  const submit = () => {
    if (!valid) return;
    const body = editing
      ? { date: f.date, startTime: f.startTime, endTime: f.endTime, topic: f.topic || null, note: f.note || null }
      : { batchId: f.batchId, tutorUserId: canManage ? f.tutorUserId || null : undefined, date: f.date, startTime: f.startTime, endTime: f.endTime, topic: f.topic || null, note: f.note || null };
    save.mutate(
      { id: editing?.id, body },
      {
        onSuccess: () => {
          toast.success(editing ? t('Session saved') : t('Session recorded'));
          onClose();
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not save the session.'))),
      },
    );
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={editing ? t('Edit session') : t('Record a session')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button onClick={submit} isLoading={save.isPending} disabled={!valid}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Select
          label={t('Batch')}
          value={f.batchId}
          disabled={!!editing}
          onChange={(e) => pickBatch(e.target.value)}
          options={[{ value: '', label: t('Choose a batch') }, ...(opts.data?.batches ?? []).map((b) => ({ value: b.id, label: `${b.name} · ${b.course}` }))]}
        />
        {canManage && !editing && (
          <Select
            label={t('Tutor who ran it')}
            helperText={t('Pick the substitute if someone else took the class.')}
            value={f.tutorUserId}
            onChange={(e) => setF({ ...f, tutorUserId: e.target.value })}
            options={[{ value: '', label: t('Batch tutor') }, ...(opts.data?.tutors ?? []).map((u) => ({ value: u.id, label: u.name }))]}
          />
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input label={t('Date')} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          <Input label={t('Start')} type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} />
          <Input
            label={t('End')}
            type="time"
            value={f.endTime}
            onChange={(e) => setF({ ...f, endTime: e.target.value })}
            error={f.startTime && f.endTime && f.endTime <= f.startTime ? t('End time must be after start time') : undefined}
          />
        </div>
        <Input label={t('Topic')} value={f.topic} maxLength={200} onChange={(e) => setF({ ...f, topic: e.target.value })} placeholder={t('What was taught (optional)')} />
        <Textarea label={t('Note')} value={f.note} maxLength={1000} rows={2} onChange={(e) => setF({ ...f, note: e.target.value })} />
        {!canManage && <p className="text-xs text-slate-500">{t('The office checks and approves each session before it counts for pay.')}</p>}
      </div>
    </Modal>
  );
};

const TutorSessionsPage: React.FC = () => {
  const t = useT();
  const [month, setMonth] = React.useState(thisMonth);
  const [tab, setTab] = React.useState<'all' | 'SUBMITTED'>('all');
  const opts = useTutorOptions();
  const canManage = !!opts.data?.canManage;
  const canCreate = useCan('tutorPayouts', 'create');
  const canEdit = useCan('tutorPayouts', 'edit');
  const canDelete = useCan('tutorPayouts', 'delete');
  const canApprove = useCan('tutorPayouts', 'approve');
  const list = useSessions(month, tab === 'all' ? undefined : tab);
  const pending = useSessions(month, 'SUBMITTED');
  const approve = useApproveSession();
  const reject = useRejectSession();
  const del = useDeleteSession();
  const [form, setForm] = React.useState<{ open: boolean; editing: TutorSession | null }>({ open: false, editing: null });
  const [rejecting, setRejecting] = React.useState<TutorSession | null>(null);
  const [reason, setReason] = React.useState('');

  const onApprove = (s: TutorSession) =>
    approve.mutate(s.id, { onSuccess: () => toast.success(t('Session approved')), onError: (e) => toast.error(apiMessage(e, t('Could not approve.'))) });
  const onReject = () => {
    if (!rejecting || !reason.trim()) return;
    reject.mutate(
      { id: rejecting.id, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(t('Session rejected'));
          setRejecting(null);
          setReason('');
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not reject.'))),
      },
    );
  };
  const onDelete = (s: TutorSession) => {
    if (!window.confirm(t('Delete this session?'))) return;
    del.mutate(s.id, { onSuccess: () => toast.success(t('Session deleted')), onError: (e) => toast.error(apiMessage(e, t('Could not delete.'))) });
  };

  const rows = list.data ?? [];
  const totalMinutes = rows.filter((s) => s.status === 'APPROVED').reduce((n, s) => n + s.minutes, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Tutor sessions')}
        description={canManage ? t('Classes tutors ran. Approve them so per-session and per-hour pay counts them.') : t('Record each class you take. The office approves it before it counts for pay.')}
        actions={canCreate ? <Button leftIcon={<Plus className="w-4 h-4" />} onClick={() => setForm({ open: true, editing: null })}>{t('Record a session')}</Button> : undefined}
      />
      <div className="flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
        <Input label={t('Month')} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} containerClassName="w-full sm:w-56" />
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('Approved this month: {n} sessions, {h}', { n: formatNumber(rows.filter((s) => s.status === 'APPROVED').length), h: hoursText(totalMinutes) })}</p>
      </div>
      {canManage && (
        <Tabs
          value={tab}
          onChange={(v) => setTab(v as 'all' | 'SUBMITTED')}
          tabs={[
            { id: 'all', label: t('All sessions') },
            { id: 'SUBMITTED', label: t('Waiting for approval'), count: pending.data?.length ?? 0 },
          ]}
        />
      )}
      {list.isLoading ? (
        <SkeletonRows rows={5} />
      ) : list.isError ? (
        <ErrorState onRetry={() => list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<CalendarClock className="w-6 h-6" />} title={t('No sessions this month')} description={t('Recorded sessions show here.')} />
      ) : (
        <Table>
          <TableHead>
            <TableHeaderCell>{t('Date')}</TableHeaderCell>
            <TableHeaderCell>{t('Batch')}</TableHeaderCell>
            {canManage && <TableHeaderCell>{t('Tutor')}</TableHeaderCell>}
            <TableHeaderCell className="text-right">{t('Time')}</TableHeaderCell>
            <TableHeaderCell>{t('Status')}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('Actions')}</TableHeaderCell>
          </TableHead>
          <tbody>
            {rows.map((s) => {
              const ownEditable = s.status !== 'APPROVED';
              return (
                <TableRow key={s.id}>
                  <TableCell className="whitespace-nowrap tabular-nums">{s.date}</TableCell>
                  <TableCell>
                    <span className="font-medium">{s.batchName}</span>
                    <span className="block text-xs text-slate-500">{s.topic || s.course}</span>
                  </TableCell>
                  {canManage && <TableCell>{s.tutorName}</TableCell>}
                  <TableCell className="text-right tabular-nums whitespace-nowrap">
                    {s.startTime}–{s.endTime}
                    <span className="block text-xs text-slate-500">{hoursText(s.minutes)}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={SESSION_BADGE[s.status]}>{t(SESSION_LABEL[s.status])}</Badge>
                    {s.status === 'REJECTED' && s.rejectReason && <span className="block text-xs text-slate-500 mt-1">{s.rejectReason}</span>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1 flex-wrap">
                      {canManage && canApprove && s.status !== 'APPROVED' && (
                        <Button size="sm" variant="secondary" leftIcon={<Check className="w-4 h-4" />} onClick={() => onApprove(s)} isLoading={approve.isPending && approve.variables === s.id}>{t('Approve')}</Button>
                      )}
                      {canManage && canApprove && s.status === 'SUBMITTED' && (
                        <Button size="sm" variant="ghost" leftIcon={<X className="w-4 h-4" />} onClick={() => { setRejecting(s); setReason(''); }}>{t('Reject')}</Button>
                      )}
                      {canEdit && (canManage || ownEditable) && (
                        <Button size="icon-sm" variant="ghost" aria-label={t('Edit')} onClick={() => setForm({ open: true, editing: s })}><Pencil className="w-4 h-4" /></Button>
                      )}
                      {canDelete && (canManage || ownEditable) && (
                        <Button size="icon-sm" variant="ghost" aria-label={t('Delete')} onClick={() => onDelete(s)}><Trash2 className="w-4 h-4 text-red-600" /></Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </tbody>
        </Table>
      )}

      <SessionForm open={form.open} editing={form.editing} onClose={() => setForm({ open: false, editing: null })} />
      <Modal
        isOpen={!!rejecting}
        onClose={() => setRejecting(null)}
        title={t('Reject session')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejecting(null)}>{t('Cancel')}</Button>
            <Button variant="danger" leftIcon={<X className="w-4 h-4" />} onClick={onReject} isLoading={reject.isPending} disabled={!reason.trim()}>{t('Reject')}</Button>
          </div>
        }
      >
        <Textarea label={t('Reason (the tutor sees this)')} value={reason} maxLength={500} rows={3} onChange={(e) => setReason(e.target.value)} autoFocus />
      </Modal>
    </div>
  );
};

export default TutorSessionsPage;
