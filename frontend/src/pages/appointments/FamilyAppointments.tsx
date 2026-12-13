import React from 'react';
import toast from 'react-hot-toast';
import { CalendarClock, CalendarDays, History } from 'lucide-react';
import { Avatar, Button, Card, CardHeader, ErrorState, Modal, PageHeader, Select, SkeletonText, Textarea, Alert } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import {
  apiErrorMessage, useBook, useBookingAction, useMyBookings, useMyTeachers, useSlots, type FamilyBooking,
} from './appointments.api';
import { CalendarButton, PlaceLine, SlotPicker, StatusBadge, dayLabel, useDigits, useTime12 } from './shared';

// =============================================================================
// T9 — guardians (and students, if the school allows) book parent–teacher
// meetings: child → teacher → free slot → reason. Upcoming meetings can be
// cancelled or moved until the school's cut-off; any can go to a calendar.
// =============================================================================

const REASONS = ['Academic progress', 'Behaviour', 'Attendance', 'Health or wellbeing', 'Fees or admin', 'Other'];

const BookingRow: React.FC<{ b: FamilyBooking; cutoff: number; onReschedule?: (b: FamilyBooking) => void }> = ({ b, cutoff, onReschedule }) => {
  const t = useT();
  const digits = useDigits();
  const time12 = useTime12();
  const action = useBookingAction();
  const [confirming, setConfirming] = React.useState(false);
  const active = b.status === 'PENDING' || b.status === 'CONFIRMED';
  return (
    <li className="py-3 first:pt-0 last:pb-0 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900 dark:text-white">
            {dayLabel(b.date)} · <span className="tabular-nums">{time12(b.startTime)}–{time12(b.endTime)}</span>
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {b.teacher?.name}
            {b.student ? ` · ${b.student.firstName} ${b.student.lastName}` : ''}
          </p>
        </div>
        <StatusBadge status={b.status} />
      </div>
      <PlaceLine mode={b.mode} location={b.location} meetingUrl={b.meetingUrl} />
      {b.reason && <p className="text-sm text-slate-600 dark:text-slate-300">{t('Reason')}: {t(b.reason)}</p>}
      {b.cancelReason && b.status !== 'CONFIRMED' && <p className="text-xs text-slate-500">{t('Note')}: {b.cancelReason}</p>}
      {active && (
        <div className="flex flex-wrap gap-2">
          <CalendarButton id={b.id} date={b.date} />
          {b.canChange ? (
            <>
              {onReschedule && (
                <Button size="sm" variant="secondary" onClick={() => onReschedule(b)}>
                  {t('Change time')}
                </Button>
              )}
              <Button size="sm" variant="danger-soft" onClick={() => setConfirming(true)}>
                {t('Cancel')}
              </Button>
            </>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 self-center">{t('Changes close {n} hours before. Please call the school.', { n: digits(String(cutoff)) })}</p>
          )}
        </div>
      )}
      <Modal
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        title={t('Cancel this meeting?')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>{t('Keep it')}</Button>
            <Button
              variant="danger"
              isLoading={action.isPending}
              onClick={() =>
                action.mutate(
                  { id: b.id, action: 'cancel', body: { reason: null } },
                  {
                    onSuccess: () => { toast.success(t('Meeting cancelled')); setConfirming(false); },
                    onError: (e) => toast.error(apiErrorMessage(e, t('Could not cancel the meeting'))),
                  },
                )
              }
            >
              {t('Cancel meeting')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('The teacher will be told. You can book another time afterwards.')}</p>
      </Modal>
    </li>
  );
};

const RescheduleModal: React.FC<{ booking: FamilyBooking | null; onClose: () => void }> = ({ booking, onClose }) => {
  const t = useT();
  const [pick, setPick] = React.useState<string | null>(null);
  const slots = useSlots({ teacherId: booking?.teacherId, studentId: booking?.studentId }, Boolean(booking));
  const action = useBookingAction();
  React.useEffect(() => setPick(null), [booking]);
  return (
    <Modal
      isOpen={Boolean(booking)}
      onClose={onClose}
      size="xl"
      title={t('Choose a new time')}
      description={booking?.teacher?.name}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Close')}</Button>
          <Button
            disabled={!pick}
            isLoading={action.isPending}
            onClick={() =>
              booking && pick &&
              action.mutate(
                { id: booking.id, action: 'reschedule', body: { startAt: pick } },
                {
                  onSuccess: () => { toast.success(t('Meeting moved')); onClose(); },
                  onError: (e) => toast.error(apiErrorMessage(e, t('Could not move the meeting'))),
                },
              )
            }
          >
            {t('Move meeting')}
          </Button>
        </div>
      }
    >
      {slots.isLoading ? <SkeletonText lines={4} /> : <SlotPicker slots={slots.data?.slots ?? []} value={pick} onChange={setPick} emptyText={t('No free times in the next two weeks.')} />}
    </Modal>
  );
};

const BookCard: React.FC = () => {
  const t = useT();
  const q = useMyTeachers();
  const book = useBook();
  const [childId, setChildId] = React.useState('');
  const [teacherId, setTeacherId] = React.useState('');
  const [pick, setPick] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState(REASONS[0]);
  const [note, setNote] = React.useState('');
  const children = q.data?.children ?? [];
  const child = children.find((c) => c.student.id === childId) ?? children[0];
  const slots = useSlots({ teacherId, studentId: child?.student.id }, Boolean(child && teacherId));
  React.useEffect(() => setPick(null), [teacherId, childId]);

  if (q.isLoading) return <Card><SkeletonText lines={4} /></Card>;
  if (q.isError) return <ErrorState title={t('Could not load your teachers')} onRetry={() => q.refetch()} />;
  if (!q.data?.canBook) return <Alert tone="info">{t('Online booking is not available for your account. Please contact the school office.')}</Alert>;
  if (children.length === 0) return <EmptyState title={t('No students linked')} description={t('Ask the school to link your child to your account.')} />;

  const submit = () => {
    if (!child || !teacherId || !pick) return;
    book.mutate(
      { studentId: child.student.id, teacherId, startAt: pick, reason, note: note.trim() || null },
      {
        onSuccess: (b) => {
          toast.success(b.status === 'CONFIRMED' ? t('Meeting booked and confirmed') : t('Request sent. The teacher will confirm it.'));
          setPick(null);
          setNote('');
        },
        onError: (e) => toast.error(apiErrorMessage(e, t('Could not book the meeting'))),
      },
    );
  };

  return (
    <Card className="space-y-5">
      <CardHeader icon={<CalendarClock className="w-5 h-5" />} title={t('Book a meeting')} description={t('Pick a teacher and a free time.')} />
      {children.length > 1 && (
        <Select
          label={t('Child')}
          value={child?.student.id ?? ''}
          onChange={(e) => { setChildId(e.target.value); setTeacherId(''); }}
          options={children.map((c) => ({ value: c.student.id, label: `${c.student.firstName} ${c.student.lastName}${c.student.className ? ` · ${c.student.className}` : ''}` }))}
        />
      )}
      <fieldset>
        <legend className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">{t('Teacher')}</legend>
        {child && child.teachers.length === 0 ? (
          <p className="text-sm text-slate-500">{t('No teachers are assigned to this class yet.')}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {child?.teachers.map((tc) => {
              const on = tc.id === teacherId;
              return (
                <button
                  key={tc.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setTeacherId(tc.id)}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                    on ? 'border-primary-600 bg-primary-50 dark:bg-primary-500/15' : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  <Avatar size="sm" name={tc.name} src={tc.avatarUrl} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-sm text-slate-900 dark:text-white truncate">{tc.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                      {[tc.isClassTeacher ? t('Class teacher') : null, ...tc.subjects].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
      {teacherId && (
        <div>
          <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">{t('Free times')}</h3>
          {slots.isLoading ? (
            <SkeletonText lines={3} />
          ) : slots.isError ? (
            <ErrorState compact title={apiErrorMessage(slots.error, t('Could not load free times'))} onRetry={() => slots.refetch()} />
          ) : (
            <SlotPicker slots={slots.data?.slots ?? []} value={pick} onChange={setPick} emptyText={t('This teacher has no free times in the next two weeks.')} />
          )}
        </div>
      )}
      {pick && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select label={t('Reason')} value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS.map((r) => ({ value: r, label: t(r) }))} />
          <Textarea label={t('Note for the teacher (optional)')} value={note} maxLength={1000} rows={2} onChange={(e) => setNote(e.target.value)} />
          <div className="sm:col-span-2 flex justify-end">
            <Button onClick={submit} isLoading={book.isPending} fullWidth className="sm:w-auto">{t('Book meeting')}</Button>
          </div>
        </div>
      )}
    </Card>
  );
};

const FamilyAppointments: React.FC = () => {
  const t = useT();
  const isStudent = useAuthStore((s) => s.user?.role) === 'STUDENT';
  const mine = useMyBookings();
  const [moving, setMoving] = React.useState<FamilyBooking | null>(null);
  const cutoff = mine.data?.cancelCutoffHours ?? 12;
  return (
    <div className="space-y-6">
      {/* B116: a student books with their own teachers, not "your child's". */}
      <PageHeader
        title={t('Parent–teacher meetings')}
        description={isStudent ? t('Book a meeting with your teachers.') : t("Book a meeting with your child's teachers.")}
      />
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3"><BookCard /></div>
        <div className="xl:col-span-2 space-y-6">
          <Card>
            <CardHeader icon={<CalendarDays className="w-5 h-5" />} title={t('Upcoming meetings')} />
            <div className="mt-3">
              {mine.isLoading ? (
                <SkeletonText lines={3} />
              ) : mine.isError ? (
                <ErrorState compact title={t('Could not load your meetings')} onRetry={() => mine.refetch()} />
              ) : (mine.data?.upcoming ?? []).length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('No upcoming meetings.')}</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-white/6">
                  {mine.data!.upcoming.map((b) => <BookingRow key={b.id} b={b} cutoff={cutoff} onReschedule={setMoving} />)}
                </ul>
              )}
            </div>
          </Card>
          {(mine.data?.past ?? []).length > 0 && (
            <Card>
              <CardHeader icon={<History className="w-5 h-5" />} title={t('Past and cancelled')} />
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/6">
                {mine.data!.past.slice(0, 20).map((b) => <BookingRow key={b.id} b={b} cutoff={cutoff} />)}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <RescheduleModal booking={moving} onClose={() => setMoving(null)} />
    </div>
  );
};

export default FamilyAppointments;
