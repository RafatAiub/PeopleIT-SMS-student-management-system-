import React from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarOff, ChevronLeft, ChevronRight, Edit3, Phone, Plus, Trash2, Users } from 'lucide-react';
import {
  Badge, Button, Card, CardHeader, Checkbox, ErrorState, Input, Modal, PageHeader, Select, SkeletonText, TabPanel, Tabs, Textarea, type TabItem,
} from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatNumber, useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import {
  WEEKDAYS, apiErrorMessage, useAddDaysOff, useAvailability, useBookingAction, useDaysOff, useDeleteAvailability, useDeleteDayOff, useDeletePtm,
  usePtmEvents, useSaveAvailability, useSaveNotes, useSavePtm, useStaffBookings, useTeachers,
  type AvailabilityRule, type Mode, type PtmEvent, type StaffBooking,
} from './appointments.api';
import { CalendarButton, PlaceLine, StatusBadge, dayLabel, useDigits, useTime12, useWeekday } from './shared';

// =============================================================================
// T9 — staff side. Teachers: their schedule, weekly availability and days
// off. Admin/management: the same for any teacher, plus school-wide PTM days.
// Settings live in Settings → Appointments.
// =============================================================================

const isoToday = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10); // Dhaka "today"; the server re-checks
const shift = (key: string, days: number) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const onErr = (t: (k: string) => string, fallback: string) => (e: unknown) => toast.error(apiErrorMessage(e, t(fallback)));

function useIsManager() {
  const role = useAuthStore((s) => s.user?.role);
  return role === 'ADMIN' || role === 'MANAGEMENT' || role === 'SUPER_ADMIN';
}

/** Managers pick a teacher; teachers always act as themselves. */
const TeacherPicker: React.FC<{ value: string; onChange: (id: string) => void; allowAll?: boolean }> = ({ value, onChange, allowAll }) => {
  const t = useT();
  const q = useTeachers();
  const options = [
    ...(allowAll ? [{ value: '', label: t('All teachers') }] : []),
    ...(q.data?.teachers ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];
  return <Select label={t('Teacher')} value={value} onChange={(e) => onChange(e.target.value)} options={options} placeholder={allowAll ? undefined : t('Choose a teacher')} containerClassName="sm:max-w-xs" />;
};

/* ── Schedule ─────────────────────────────────────────────────────────────── */

const NotesModal: React.FC<{ booking: StaffBooking | null; onClose: () => void }> = ({ booking, onClose }) => {
  const t = useT();
  const save = useSaveNotes();
  const [text, setText] = React.useState('');
  React.useEffect(() => setText(booking?.staffNote ?? ''), [booking]);
  return (
    <Modal
      isOpen={Boolean(booking)}
      onClose={onClose}
      title={t('Private notes')}
      description={t('Only staff can see these notes. Families never see them.')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Close')}</Button>
          <Button
            isLoading={save.isPending}
            onClick={() => booking && save.mutate({ id: booking.id, staffNote: text.trim() || null }, { onSuccess: () => { toast.success(t('Notes saved')); onClose(); }, onError: onErr(t, 'Could not save the notes') })}
          >
            {t('Save notes')}
          </Button>
        </div>
      }
    >
      <Textarea label={t('Notes')} rows={6} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
    </Modal>
  );
};

const BookingCard: React.FC<{ b: StaffBooking; showTeacher: boolean; onNotes: (b: StaffBooking) => void }> = ({ b, showTeacher, onNotes }) => {
  const t = useT();
  const digits = useDigits();
  const time12 = useTime12();
  const act = useBookingAction();
  const started = new Date(b.startAt).getTime() <= Date.now();
  const active = b.status === 'PENDING' || b.status === 'CONFIRMED';
  const run = (action: 'cancel' | 'decision' | 'outcome', body: Record<string, unknown>, ok: string) =>
    act.mutate({ id: b.id, action, body }, { onSuccess: () => toast.success(t(ok)), onError: onErr(t, 'Could not update the meeting') });
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
        <div className="sm:w-28 shrink-0 font-semibold tabular-nums text-slate-900 dark:text-white">{time12(b.startTime)}–{time12(b.endTime)}</div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-white">{b.student.firstName} {b.student.lastName}</span>
            <span className="text-xs text-slate-500">{[b.student.className, b.student.sectionName].filter(Boolean).join(' · ')}</span>
            <StatusBadge status={b.status} />
          </div>
          {showTeacher && <p className="text-sm text-slate-600 dark:text-slate-300">{t('Teacher')}: {b.teacher.name}</p>}
          {(b.guardian || b.bookedBy) && (
            <p className="text-sm text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2">
              <span>{b.guardian?.name ?? b.bookedBy}</span>
              {b.guardian?.phone && (
                <a href={`tel:${b.guardian.phone}`} className="inline-flex items-center gap-1 text-primary-700 dark:text-primary-400 underline-offset-2 hover:underline">
                  <Phone className="w-3.5 h-3.5" aria-hidden />{b.guardian.phone}
                </a>
              )}
            </p>
          )}
          {b.reason && <p className="text-sm">{t('Reason')}: {t(b.reason)}</p>}
          {b.note && <p className="text-sm text-slate-600 dark:text-slate-300 italic">“{b.note}”</p>}
          <PlaceLine mode={b.mode} location={b.location} meetingUrl={b.meetingUrl} />
          {b.staffNote && <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{t('Private notes')}: {b.staffNote}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {b.status === 'PENDING' && (
              <>
                <Button size="sm" onClick={() => run('decision', { decision: 'CONFIRM' }, 'Meeting accepted')} disabled={act.isPending}>{t('Accept')}</Button>
                <Button size="sm" variant="danger-soft" onClick={() => run('decision', { decision: 'DECLINE', reason: null }, 'Meeting declined')} disabled={act.isPending}>{t('Decline')}</Button>
              </>
            )}
            {started && b.status !== 'CANCELLED' && b.status !== 'DECLINED' && (
              <>
                <Button size="sm" variant={b.status === 'ATTENDED' ? 'primary' : 'secondary'} aria-pressed={b.status === 'ATTENDED'} onClick={() => run('outcome', { outcome: 'ATTENDED' }, 'Marked as attended')} disabled={act.isPending}>{t('Attended')}</Button>
                <Button size="sm" variant={b.status === 'NO_SHOW' ? 'danger' : 'secondary'} aria-pressed={b.status === 'NO_SHOW'} onClick={() => run('outcome', { outcome: 'NO_SHOW' }, 'Marked as no-show')} disabled={act.isPending}>{t('No-show')}</Button>
              </>
            )}
            <Button size="sm" variant="ghost" leftIcon={<Edit3 className="w-4 h-4" />} onClick={() => onNotes(b)}>{t('Notes')}</Button>
            {active && <CalendarButton id={b.id} date={b.date} />}
            {active && !started && (
              <Button size="sm" variant="ghost" className="text-red-700 dark:text-red-300" onClick={() => window.confirm(t('Cancel this meeting? The family will be told.')) && run('cancel', { reason: null }, 'Meeting cancelled')}>
                {t('Cancel')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
};

const ScheduleTab: React.FC = () => {
  const t = useT();
  const manager = useIsManager();
  const weekday = useWeekday();
  const [teacherId, setTeacherId] = React.useState('');
  const [view, setView] = React.useState<'day' | 'week'>('week');
  const [from, setFrom] = React.useState(isoToday());
  const [notes, setNotes] = React.useState<StaffBooking | null>(null);
  const to = view === 'day' ? from : shift(from, 6);
  const q = useStaffBookings({ teacherId: teacherId || undefined, from, to });
  const byDay = React.useMemo(() => {
    const m = new Map<string, StaffBooking[]>();
    for (const b of q.data?.bookings ?? []) m.set(b.date, [...(m.get(b.date) ?? []), b]);
    return [...m.entries()];
  }, [q.data]);
  const pending = (q.data?.bookings ?? []).filter((b) => b.status === 'PENDING').length;
  return (
    <div className="space-y-4">
      <Card className="flex flex-col sm:flex-row sm:items-end gap-3 flex-wrap">
        {manager && <TeacherPicker value={teacherId} onChange={setTeacherId} allowAll />}
        <div role="group" aria-label={t('View')} className="inline-flex rounded-lg border border-slate-300 dark:border-white/12 overflow-hidden self-start sm:self-auto">
          {(['day', 'week'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`px-3 min-h-9 text-sm font-semibold ${view === v ? 'bg-primary-700 text-white' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'}`}>
              {v === 'day' ? t('Day') : t('Week')}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-1">
          <Button variant="secondary" size="icon" aria-label={t('Previous')} onClick={() => setFrom(shift(from, view === 'day' ? -1 : -7))}><ChevronLeft className="w-4 h-4" /></Button>
          <Input type="date" label={t('From')} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} containerClassName="w-40" />
          <Button variant="secondary" size="icon" aria-label={t('Next')} onClick={() => setFrom(shift(from, view === 'day' ? 1 : 7))}><ChevronRight className="w-4 h-4" /></Button>
        </div>
        {pending > 0 && <Badge variant="warning">{t('{n} waiting for you', { n: formatNumber(pending) })}</Badge>}
      </Card>
      {q.isLoading ? (
        <SkeletonText lines={6} />
      ) : q.isError ? (
        <ErrorState title={apiErrorMessage(q.error, t('Could not load meetings'))} onRetry={() => q.refetch()} />
      ) : byDay.length === 0 ? (
        <EmptyState title={t('No meetings in this period')} description={t('Bookings appear here as families book your free times.')} />
      ) : (
        byDay.map(([day, list]) => (
          <Card key={day}>
            <CardHeader title={`${weekday(day, 'long')}, ${dayLabel(day)}`} description={list.length === 1 ? t('1 meeting') : t('{n} meetings', { n: formatNumber(list.length) })} />
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/6">
              {list.map((b) => <BookingCard key={b.id} b={b} showTeacher={manager && !teacherId} onNotes={setNotes} />)}
            </ul>
          </Card>
        ))
      )}
      <NotesModal booking={notes} onClose={() => setNotes(null)} />
    </div>
  );
};

/* ── Availability ─────────────────────────────────────────────────────────── */

type RuleForm = { dayOfWeek: string; startTime: string; endTime: string; slotMinutes: string; capacity: string; mode: Mode; location: string; meetingUrl: string; active: boolean };
const BLANK_RULE: RuleForm = { dayOfWeek: '0', startTime: '14:00', endTime: '15:00', slotMinutes: '15', capacity: '1', mode: 'IN_PERSON', location: '', meetingUrl: '', active: true };

const RuleModal: React.FC<{ rule: AvailabilityRule | 'new' | null; teacherId: string | undefined; onClose: () => void }> = ({ rule, teacherId, onClose }) => {
  const t = useT();
  const save = useSaveAvailability();
  const editing = rule && rule !== 'new' ? rule : null;
  const [f, setF] = React.useState<RuleForm>(BLANK_RULE);
  React.useEffect(() => {
    if (!rule) return;
    setF(editing ? { dayOfWeek: String(editing.dayOfWeek), startTime: editing.startTime, endTime: editing.endTime, slotMinutes: String(editing.slotMinutes), capacity: String(editing.capacity), mode: editing.mode, location: editing.location ?? '', meetingUrl: editing.meetingUrl ?? '', active: editing.active } : BLANK_RULE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rule]);
  const set = (p: Partial<RuleForm>) => setF((x) => ({ ...x, ...p }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {
      dayOfWeek: Number(f.dayOfWeek), startTime: f.startTime, endTime: f.endTime, slotMinutes: Number(f.slotMinutes), capacity: Number(f.capacity),
      mode: f.mode, location: f.location || null, meetingUrl: f.meetingUrl || null, active: f.active,
    };
    if (!editing && teacherId) body.teacherId = teacherId;
    save.mutate({ id: editing?.id, body }, { onSuccess: () => { toast.success(t('Availability saved')); onClose(); }, onError: onErr(t, 'Could not save the availability') });
  };
  return (
    <Modal isOpen={Boolean(rule)} onClose={onClose} title={editing ? t('Edit weekly time') : t('Add weekly time')} size="lg">
      <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select label={t('Day')} value={f.dayOfWeek} onChange={(e) => set({ dayOfWeek: e.target.value })} options={WEEKDAYS.map((d, i) => ({ value: String(i), label: t(d) }))} />
        <Select label={t('Meeting length')} value={f.slotMinutes} onChange={(e) => set({ slotMinutes: e.target.value })} options={['10', '15', '20', '30', '45', '60'].map((m) => ({ value: m, label: t('{n} minutes', { n: m }) }))} />
        <Input type="time" label={t('From')} required value={f.startTime} onChange={(e) => set({ startTime: e.target.value })} />
        <Input type="time" label={t('To')} required value={f.endTime} onChange={(e) => set({ endTime: e.target.value })} />
        <Input type="number" min={1} max={20} label={t('Families per slot')} value={f.capacity} onChange={(e) => set({ capacity: e.target.value })} />
        <Select label={t('Where')} value={f.mode} onChange={(e) => set({ mode: e.target.value as Mode })} options={[{ value: 'IN_PERSON', label: t('At school') }, { value: 'ONLINE', label: t('Online') }]} />
        {f.mode === 'ONLINE' ? (
          <Input type="url" label={t('Meeting link')} placeholder="https://meet.google.com/…" value={f.meetingUrl} onChange={(e) => set({ meetingUrl: e.target.value })} containerClassName="sm:col-span-2" />
        ) : (
          <Input label={t('Room or place')} placeholder={t('e.g. Teachers’ room, 2nd floor')} value={f.location} onChange={(e) => set({ location: e.target.value })} containerClassName="sm:col-span-2" />
        )}
        <div className="sm:col-span-2"><Checkbox label={t('Open for booking')} checked={f.active} onChange={(e) => set({ active: e.target.checked })} /></div>
        <div className="sm:col-span-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" isLoading={save.isPending}>{t('Save')}</Button>
        </div>
      </form>
    </Modal>
  );
};

const DaysOffCard: React.FC<{ teacherId: string | undefined; enabled: boolean }> = ({ teacherId, enabled }) => {
  const t = useT();
  const q = useDaysOff(teacherId, enabled);
  const add = useAddDaysOff();
  const del = useDeleteDayOff();
  const [f, setF] = React.useState({ date: '', endDate: '', reason: '' });
  return (
    <Card className="space-y-3">
      <CardHeader icon={<CalendarOff className="w-5 h-5" />} title={t('Days away')} description={t('Leave, training or other days with no meetings. School holidays are blocked automatically.')} />
      <form
        className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate(
            { teacherId, date: f.date, endDate: f.endDate || undefined, reason: f.reason || null },
            {
              onSuccess: (r) => {
                toast.success(r.affectedBookings > 0 ? t('Saved. {n} existing meetings fall on these days. Please cancel them.', { n: formatNumber(r.affectedBookings) }) : t('Days away saved'));
                setF({ date: '', endDate: '', reason: '' });
              },
              onError: onErr(t, 'Could not save'),
            },
          );
        }}
      >
        <Input type="date" label={t('First day')} required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <Input type="date" label={t('Last day (optional)')} value={f.endDate} min={f.date || undefined} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
        <Input label={t('Reason (optional)')} value={f.reason} maxLength={200} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        <Button type="submit" isLoading={add.isPending} disabled={!enabled || !f.date}>{t('Add')}</Button>
      </form>
      {(q.data ?? []).length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {q.data!.map((d) => (
            <li key={d.id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-white/10 pl-3 pr-1 py-1 text-sm">
              {dayLabel(d.date)}{d.reason ? ` · ${d.reason}` : ''}
              <button type="button" aria-label={t('Remove {d}', { d: dayLabel(d.date) })} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/10" onClick={() => del.mutate(d.id, { onError: onErr(t, 'Could not remove') })}>
                <Trash2 className="w-3.5 h-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};

const AvailabilityTab: React.FC = () => {
  const t = useT();
  const manager = useIsManager();
  const digits = useDigits();
  const time12 = useTime12();
  const teachers = useTeachers();
  const [teacherId, setTeacherId] = React.useState('');
  const effective = manager ? teacherId || teachers.data?.myTeacherId || '' : undefined;
  const ready = !manager || Boolean(effective);
  const q = useAvailability(manager ? effective || undefined : undefined, ready);
  const del = useDeleteAvailability();
  const [editing, setEditing] = React.useState<AvailabilityRule | 'new' | null>(null);
  return (
    <div className="space-y-4">
      {manager && (
        <Card>
          <TeacherPicker value={effective ?? ''} onChange={setTeacherId} />
        </Card>
      )}
      {!ready ? (
        <EmptyState title={t('Choose a teacher')} description={t('Pick a teacher to see and change their meeting times.')} />
      ) : (
        <>
          <Card className="space-y-3">
            <CardHeader
              title={t('Weekly meeting times')}
              description={t('Families can book these times every week.')}
              actions={<Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setEditing('new')}>{t('Add time')}</Button>}
            />
            {q.isLoading ? (
              <SkeletonText lines={3} />
            ) : q.isError ? (
              <ErrorState compact title={apiErrorMessage(q.error, t('Could not load availability'))} onRetry={() => q.refetch()} />
            ) : (q.data?.rules ?? []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('No weekly times yet. Add one so families can book.')}</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-white/6">
                {q.data!.rules.map((r) => (
                  <li key={r.id} className="py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-semibold w-28">{t(WEEKDAYS[r.dayOfWeek])}</span>
                    <span className="tabular-nums">{time12(r.startTime)}–{time12(r.endTime)}</span>
                    <span className="text-sm text-slate-500">{t('{n} minutes', { n: digits(String(r.slotMinutes)) })}{r.capacity > 1 ? ` · ${t('{n} per slot', { n: digits(String(r.capacity)) })}` : ''}</span>
                    <PlaceLine mode={r.mode} location={r.location} meetingUrl={r.meetingUrl} />
                    {!r.active && <Badge variant="neutral">{t('Paused')}</Badge>}
                    <span className="ml-auto flex gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={t('Edit')} onClick={() => setEditing(r)}><Edit3 className="w-4 h-4" /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label={t('Delete')} onClick={() => window.confirm(t('Delete this weekly time? Existing bookings stay.')) && del.mutate(r.id, { onError: onErr(t, 'Could not delete') })}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <DaysOffCard teacherId={manager ? effective || undefined : undefined} enabled={ready} />
        </>
      )}
      <RuleModal rule={editing} teacherId={manager ? effective || undefined : undefined} onClose={() => setEditing(null)} />
    </div>
  );
};

/* ── PTM days ─────────────────────────────────────────────────────────────── */

const PtmModal: React.FC<{ open: PtmEvent | 'new' | null; onClose: () => void }> = ({ open, onClose }) => {
  const t = useT();
  const teachers = useTeachers();
  const save = useSavePtm();
  const editing = open && open !== 'new' ? open : null;
  const blank = { title: t('Parent–teacher meeting day'), date: '', startTime: '09:00', endTime: '13:00', slotMinutes: '10', capacity: '1', mode: 'IN_PERSON' as Mode, location: '', meetingUrl: '', teacherIds: [] as string[] };
  const [f, setF] = React.useState(blank);
  React.useEffect(() => {
    if (!open) return;
    setF(editing ? { title: editing.title, date: editing.date, startTime: editing.startTime, endTime: editing.endTime, slotMinutes: String(editing.slotMinutes), capacity: String(editing.capacity), mode: editing.mode, location: editing.location ?? '', meetingUrl: editing.meetingUrl ?? '', teacherIds: editing.teacherIds } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const all = teachers.data?.teachers ?? [];
  const toggle = (id: string) => setF((x) => ({ ...x, teacherIds: x.teacherIds.includes(id) ? x.teacherIds.filter((y) => y !== id) : [...x.teacherIds, id] }));
  const perTeacher = (() => {
    const [sh, sm] = f.startTime.split(':').map(Number);
    const [eh, em] = f.endTime.split(':').map(Number);
    const mins = eh * 60 + em - (sh * 60 + sm);
    return Number(f.slotMinutes) > 0 && mins > 0 ? Math.floor(mins / Number(f.slotMinutes)) : 0;
  })();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: editing?.id,
        body: { title: f.title, date: f.date, startTime: f.startTime, endTime: f.endTime, slotMinutes: Number(f.slotMinutes), capacity: Number(f.capacity), mode: f.mode, location: f.location || null, meetingUrl: f.meetingUrl || null, teacherIds: f.teacherIds },
      },
      { onSuccess: () => { toast.success(t('PTM day saved')); onClose(); }, onError: onErr(t, 'Could not save the PTM day') },
    );
  };
  return (
    <Modal isOpen={Boolean(open)} onClose={onClose} size="xl" title={editing ? t('Edit PTM day') : t('New PTM day')} description={t('Slots are created for every chosen teacher. On that day they replace the teacher’s weekly times.')}>
      <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label={t('Title')} required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} containerClassName="sm:col-span-2" />
        <Input type="date" label={t('Date')} required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <Select label={t('Meeting length')} value={f.slotMinutes} onChange={(e) => setF({ ...f, slotMinutes: e.target.value })} options={['5', '10', '15', '20', '30'].map((m) => ({ value: m, label: t('{n} minutes', { n: m }) }))} />
        <Input type="time" label={t('From')} required value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} />
        <Input type="time" label={t('To')} required value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} />
        <Select label={t('Where')} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as Mode })} options={[{ value: 'IN_PERSON', label: t('At school') }, { value: 'ONLINE', label: t('Online') }]} />
        {f.mode === 'ONLINE' ? (
          <Input type="url" label={t('Meeting link')} value={f.meetingUrl} onChange={(e) => setF({ ...f, meetingUrl: e.target.value })} />
        ) : (
          <Input label={t('Room or place')} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
        )}
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-2 flex items-center justify-between w-full gap-2">
            <span>{t('Teachers')} ({formatNumber(f.teacherIds.length)})</span>
            <Button type="button" size="xs" variant="ghost" onClick={() => setF({ ...f, teacherIds: f.teacherIds.length === all.length ? [] : all.map((x) => x.id) })}>
              {f.teacherIds.length === all.length ? t('Clear all') : t('Select all')}
            </Button>
          </legend>
          <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1 rounded-lg border border-slate-200 dark:border-white/10 p-2">
            {all.map((x) => <Checkbox key={x.id} label={x.name} checked={f.teacherIds.includes(x.id)} onChange={() => toggle(x.id)} />)}
          </div>
        </fieldset>
        <p className="sm:col-span-2 text-sm text-slate-600 dark:text-slate-300">
          {t('{n} slots per teacher, {m} in total.', { n: formatNumber(perTeacher), m: formatNumber(perTeacher * f.teacherIds.length) })}
        </p>
        <div className="sm:col-span-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" isLoading={save.isPending} disabled={f.teacherIds.length === 0 || !f.date}>{editing ? t('Save') : t('Create slots')}</Button>
        </div>
      </form>
    </Modal>
  );
};

const PtmTab: React.FC = () => {
  const t = useT();
  const digits = useDigits();
  const time12 = useTime12();
  const q = usePtmEvents();
  const del = useDeletePtm();
  const [open, setOpen] = React.useState<PtmEvent | 'new' | null>(null);
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <CardHeader
          icon={<Users className="w-5 h-5" />}
          title={t('PTM days')}
          description={t('A school-wide parent–teacher meeting day: pick the date and teachers, and families book from the generated slots.')}
          actions={<Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setOpen('new')}>{t('New PTM day')}</Button>}
        />
        {q.isLoading ? (
          <SkeletonText lines={3} />
        ) : (q.data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('No PTM days planned.')}</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/6">
            {q.data!.map((p) => (
              <li key={p.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-white">{p.title}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {dayLabel(p.date)} · <span className="tabular-nums">{time12(p.startTime)}–{time12(p.endTime)}</span> · {t('{n} teachers', { n: formatNumber(p.teacherIds.length) })}
                  </p>
                </div>
                <Badge variant="info">{t('{b} of {s} booked', { b: formatNumber(p.bookings), s: formatNumber(p.totalSlots * p.capacity) })}</Badge>
                <span className="flex gap-1">
                  <Button size="icon-sm" variant="ghost" aria-label={t('Edit')} onClick={() => setOpen(p)}><Edit3 className="w-4 h-4" /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label={t('Delete')} onClick={() => window.confirm(t('Delete this PTM day?')) && del.mutate(p.id, { onSuccess: () => toast.success(t('PTM day deleted')), onError: onErr(t, 'Could not delete the PTM day') })}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <PtmModal open={open} onClose={() => setOpen(null)} />
    </div>
  );
};

/* ── Page ─────────────────────────────────────────────────────────────────── */

const StaffAppointments: React.FC = () => {
  const t = useT();
  const manager = useIsManager();
  const ids = manager ? ['schedule', 'availability', 'ptm'] : ['schedule', 'availability'];
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab') ?? '';
  const tab = ids.includes(requested) ? requested : 'schedule';
  const setTab = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', id); return n; }, { replace: true });
  const tabs: TabItem[] = [
    { id: 'schedule', label: t('Meetings') },
    { id: 'availability', label: t('Availability') },
    ...(manager ? [{ id: 'ptm', label: t('PTM days') }] : []),
  ];
  return (
    <div className="space-y-6">
      <PageHeader title={t('Parent–teacher meetings')} description={t('Free times, bookings and PTM days.')} />
      <div className="overflow-x-auto scrollbar-none -mx-1 px-1">
        <Tabs tabs={tabs} value={tab} onChange={setTab} label={t('Appointment sections')} idPrefix="appointments" />
      </div>
      <TabPanel id={tab} value={tab} idPrefix="appointments">
        {tab === 'schedule' && <ScheduleTab />}
        {tab === 'availability' && <AvailabilityTab />}
        {tab === 'ptm' && manager && <PtmTab />}
      </TabPanel>
    </div>
  );
};

export default StaffAppointments;
