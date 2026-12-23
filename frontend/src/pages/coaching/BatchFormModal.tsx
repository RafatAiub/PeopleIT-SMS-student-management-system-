import React from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Checkbox, Input, Modal, Select } from '@/components/ui';
import { formatCurrency, useT } from '@/i18n';
import { useModuleEnabled } from '@/hooks/useModules';
import {
  WEEKDAYS, apiMessage, useCoachingOptions, useSaveBatch,
  type Batch, type FeeType, type Instalment, type TutorPayType, type Weekday,
} from './coaching.api';

// =============================================================================
// Coaching → create / edit a batch: course, tutor, days and time, dates, seat
// limit, fee plan (one-time or instalments) and tutor pay.
// =============================================================================

export const DAY_LABELS: Record<Weekday, string> = { SAT: 'Sat', SUN: 'Sun', MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri' };

const paisa = (n: number) => Math.round(n * 100);

/** Split a fee into N equal instalments a month apart (last one takes the remainder). */
function splitEvenly(total: number, n: number, firstDue: string): Instalment[] {
  const each = Math.floor(paisa(total) / n);
  const start = firstDue ? new Date(`${firstDue}T00:00:00Z`) : new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, start.getUTCDate()));
    const amount = i === n - 1 ? paisa(total) - each * (n - 1) : each;
    return { label: `#${i + 1}`, amount: amount / 100, dueDate: d.toISOString().slice(0, 10) };
  });
}

export const BatchFormModal: React.FC<{ batch: Batch | null; open: boolean; onClose: () => void }> = ({ batch, open, onClose }) => {
  const t = useT();
  const sessionPay = useModuleEnabled('tutor_payouts');
  const save = useSaveBatch();
  const opts = useCoachingOptions(open);
  const [name, setName] = React.useState('');
  const [course, setCourse] = React.useState('');
  const [teacherId, setTeacherId] = React.useState('');
  const [days, setDays] = React.useState<Weekday[]>([]);
  const [startTime, setStartTime] = React.useState('');
  const [endTime, setEndTime] = React.useState('');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [seatLimit, setSeatLimit] = React.useState('');
  const [feeAmount, setFeeAmount] = React.useState('');
  const [feeType, setFeeType] = React.useState<FeeType>('ONE_TIME');
  const [instalments, setInstalments] = React.useState<Instalment[]>([]);
  const [feeCategoryId, setFeeCategoryId] = React.useState('');
  const [payType, setPayType] = React.useState<TutorPayType>('NONE');
  const [payRate, setPayRate] = React.useState('');
  const [smsReminders, setSmsReminders] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName(batch?.name ?? '');
    setCourse(batch?.course ?? '');
    setTeacherId(batch?.teacher?.id ?? '');
    setDays(batch?.days ?? []);
    setStartTime(batch?.startTime ?? '');
    setEndTime(batch?.endTime ?? '');
    setStartDate(batch?.startDate ?? '');
    setEndDate(batch?.endDate ?? '');
    setSeatLimit(batch?.seatLimit != null ? String(batch.seatLimit) : '');
    setFeeAmount(batch ? String(batch.feeAmount) : '');
    setFeeType(batch?.feeType ?? 'ONE_TIME');
    setInstalments(batch?.instalments ?? []);
    setFeeCategoryId(batch?.feeCategoryId ?? '');
    setPayType(batch?.tutorPayType ?? 'NONE');
    setPayRate(batch ? String(batch.tutorPayRate) : '');
    setSmsReminders(batch?.smsReminders ?? false);
  }, [open, batch]);

  const fee = Number(feeAmount) || 0;
  const planTotal = instalments.reduce((s, i) => s + paisa(Number(i.amount) || 0), 0) / 100;
  const planOk = feeType === 'ONE_TIME' || (instalments.length >= 2 && paisa(planTotal) === paisa(fee));
  const canSave = !!name.trim() && !!course.trim() && planOk;

  const toggleDay = (d: Weekday) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : WEEKDAYS.filter((w) => w === d || cur.includes(w))));
  const setRow = (i: number, patch: Partial<Instalment>) => setInstalments((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const submit = () => {
    if (!canSave) return;
    save.mutate(
      {
        id: batch?.id,
        body: {
          name: name.trim(),
          course: course.trim(),
          teacherId: teacherId || null,
          days,
          startTime: startTime || null,
          endTime: endTime || null,
          startDate: startDate || null,
          endDate: endDate || null,
          seatLimit: seatLimit ? Number(seatLimit) : null,
          feeAmount: fee,
          feeType,
          instalments: feeType === 'INSTALMENTS' ? instalments.map((i) => ({ ...i, amount: Number(i.amount) })) : null,
          feeCategoryId: feeCategoryId || null,
          smsReminders,
          tutorPayType: payType,
          tutorPayRate: Number(payRate) || 0,
        },
      },
      {
        onSuccess: () => {
          toast.success(t('Saved'));
          onClose();
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
      },
    );
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      size="xl"
      title={batch ? t('Edit batch') : t('New batch')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button onClick={submit} isLoading={save.isPending} disabled={!canSave}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label={t('Batch name')} required value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={t('For example: SSC Physics A')} />
          <Input label={t('Course or subject')} required value={course} onChange={(e) => setCourse(e.target.value)} maxLength={120} list="coaching-subjects" />
          <datalist id="coaching-subjects">
            {(opts.data?.subjects ?? []).map((s) => <option key={s.id} value={s.name} />)}
          </datalist>
          <Select
            label={t('Teacher')}
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            placeholder={t('No teacher yet')}
            options={(opts.data?.teachers ?? []).map((x) => ({ value: x.id, label: x.name }))}
          />
          <Input label={t('Seat limit')} type="number" min={1} value={seatLimit} onChange={(e) => setSeatLimit(e.target.value)} helperText={t('Leave empty for no limit')} />
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t('Class days')}</legend>
          <div className="flex flex-wrap gap-3">
            {WEEKDAYS.map((d) => (
              <Checkbox key={d} label={t(DAY_LABELS[d])} checked={days.includes(d)} onChange={() => toggleDay(d)} />
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Input label={t('Starts at')} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label={t('Ends at')} type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          <Input label={t('Start date')} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label={t('End date')} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>

        <section className="space-y-3 border-t border-slate-100 dark:border-white/6 pt-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('Course fee')}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label={t('Total course fee')} type="number" min={0} step="0.01" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
            <Select
              label={t('How students pay')}
              value={feeType}
              onChange={(e) => setFeeType(e.target.value as FeeType)}
              options={[{ value: 'ONE_TIME', label: t('One-time') }, { value: 'INSTALMENTS', label: t('Instalments') }]}
            />
            <Select
              label={t('Fee head')}
              value={feeCategoryId}
              onChange={(e) => setFeeCategoryId(e.target.value)}
              placeholder={t('Course fee (default)')}
              options={(opts.data?.feeHeads ?? []).map((x) => ({ value: x.id, label: x.name }))}
            />
          </div>
          {feeType === 'INSTALMENTS' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {[2, 3, 4, 6].map((n) => (
                  <Button key={n} size="xs" variant="outline" disabled={!(fee > 0)} onClick={() => setInstalments(splitEvenly(fee, n, startDate))}>
                    {t('Split into {n}', { n })}
                  </Button>
                ))}
              </div>
              {instalments.map((row, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end">
                  <Input label={i === 0 ? t('Label') : undefined} aria-label={t('Label')} value={row.label} onChange={(e) => setRow(i, { label: e.target.value })} maxLength={60} />
                  <Input label={i === 0 ? t('Amount') : undefined} aria-label={t('Amount')} type="number" min={0} step="0.01" value={String(row.amount)} onChange={(e) => setRow(i, { amount: Number(e.target.value) })} />
                  <Input label={i === 0 ? t('Due date') : undefined} aria-label={t('Due date')} type="date" value={row.dueDate} onChange={(e) => setRow(i, { dueDate: e.target.value })} />
                  <Button size="icon-sm" variant="ghost" aria-label={t('Remove')} onClick={() => setInstalments((rows) => rows.filter((_, k) => k !== i))}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button size="xs" variant="ghost" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setInstalments((rows) => [...rows, { label: `#${rows.length + 1}`, amount: 0, dueDate: startDate || new Date().toISOString().slice(0, 10) }])}>
                  {t('Add instalment')}
                </Button>
                <p className={planOk ? 'text-xs text-slate-500' : 'text-xs font-semibold text-red-700 dark:text-red-400'}>
                  {t('Instalments total {a} of {b}', { a: formatCurrency(planTotal), b: formatCurrency(fee) })}
                </p>
              </div>
            </div>
          )}
          <Checkbox
            label={t('Text the guardian 3 days before each fee is due, and once if it is overdue')}
            description={t('Uses your SMS credits (usually 1 per reminder). Sent every morning; nobody gets the same reminder twice.')}
            checked={smsReminders}
            onChange={(e) => setSmsReminders(e.target.checked)}
            disabled={!(fee > 0)}
          />
        </section>

        <section className="space-y-3 border-t border-slate-100 dark:border-white/6 pt-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('Tutor pay')}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={t('Pay type')}
              value={payType}
              onChange={(e) => setPayType(e.target.value as TutorPayType)}
              options={[
                { value: 'NONE', label: t('Not paid per batch') },
                { value: 'PER_STUDENT', label: t('Per student per month') },
                { value: 'FIXED', label: t('Fixed per month') },
                // Paid from recorded sessions: only with Tutor sessions & payouts on (or already set).
                ...(sessionPay || payType === 'PER_SESSION' || payType === 'PER_HOUR'
                  ? [
                      { value: 'PER_SESSION', label: t('Per session taught') },
                      { value: 'PER_HOUR', label: t('Per hour taught') },
                    ]
                  : []),
              ]}
            />
            {payType !== 'NONE' && <Input label={t('Rate')} type="number" min={0} step="0.01" value={payRate} onChange={(e) => setPayRate(e.target.value)} />}
          </div>
        </section>
      </div>
    </Modal>
  );
};

export default BatchFormModal;
