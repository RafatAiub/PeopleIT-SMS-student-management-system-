import React from 'react';
import toast from 'react-hot-toast';
import { Button, Checkbox, Input, Modal, Skeleton } from '@/components/ui';
import { formatCurrency, formatNumber, useT } from '@/i18n';
import { apiMessage, useEnrol, useStudentSearch, type BatchDetail } from './coaching.api';

// =============================================================================
// Coaching → enrol a student into a batch. Finds students by name, ID or
// phone; shows seats left and what will be billed.
// =============================================================================

export const EnrolDialog: React.FC<{ batch: BatchDetail; open: boolean; onClose: () => void }> = ({ batch, open, onClose }) => {
  const t = useT();
  const enrol = useEnrol();
  const [search, setSearch] = React.useState('');
  const [picked, setPicked] = React.useState<{ id: string; name: string } | null>(null);
  const [bill, setBill] = React.useState(true);
  const hits = useStudentSearch(search, open);
  const inBatch = new Set(batch.roster.filter((r) => r.status === 'ACTIVE').map((r) => r.studentId));
  const full = batch.seatsLeft === 0;

  React.useEffect(() => {
    if (!open) return;
    setSearch('');
    setPicked(null);
    setBill(true);
  }, [open]);

  const billText =
    batch.feeAmount > 0
      ? batch.feeType === 'INSTALMENTS'
        ? t('Create {n} fee invoices now ({amount} in total)', { n: formatNumber(batch.instalments?.length ?? 0), amount: formatCurrency(batch.feeAmount) })
        : t('Create the fee invoice now ({amount})', { amount: formatCurrency(batch.feeAmount) })
      : null;

  const submit = () => {
    if (!picked) return;
    enrol.mutate(
      { batchId: batch.id, studentId: picked.id, generateInvoices: bill },
      {
        onSuccess: (res) => {
          const n = res?.invoices?.length ?? 0;
          toast.success(n ? t('Enrolled. {n} invoices created.', { n: formatNumber(n) }) : t('Enrolled'));
          onClose();
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not enrol. Please try again.'))),
      },
    );
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t('Enrol a student')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button onClick={submit} isLoading={enrol.isPending} disabled={!picked || full}>{t('Enrol')}</Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {batch.name} · {batch.course}
          {batch.seatLimit != null && <> · {t('{n} seats left', { n: formatNumber(batch.seatsLeft ?? 0) })}</>}
        </p>
        {full && <p className="text-sm font-semibold text-red-700 dark:text-red-400">{t('This batch is full.')}</p>}
        <Input label={t('Find student')} value={search} onChange={(e) => { setSearch(e.target.value); setPicked(null); }} placeholder={t('Name, student ID or phone')} autoFocus />
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-100 dark:border-white/6 divide-y divide-slate-100 dark:divide-white/6">
          {search.trim().length < 2 ? (
            <p className="p-3 text-sm text-slate-500">{t('Type at least 2 letters to find students.')}</p>
          ) : hits.isLoading ? (
            <div className="p-3"><Skeleton className="h-4 w-1/2" /></div>
          ) : (hits.data ?? []).length === 0 ? (
            <p className="p-3 text-sm text-slate-500">{t('No students found.')}</p>
          ) : (
            (hits.data ?? []).map((s) => {
              const already = inBatch.has(s.id);
              const selected = picked?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={already}
                  onClick={() => setPicked({ id: s.id, name: s.name })}
                  aria-pressed={selected}
                  className={`w-full text-left px-3 py-2 text-sm flex justify-between gap-2 disabled:opacity-50 ${selected ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'hover:bg-slate-50 dark:hover:bg-white/5'}`}
                >
                  <span className="truncate">{s.name} <span className="opacity-70">({s.studentCode})</span></span>
                  {already && <span className="text-xs">{t('Already in this batch')}</span>}
                </button>
              );
            })
          )}
        </div>
        {billText && <Checkbox label={billText} checked={bill} onChange={(e) => setBill(e.target.checked)} />}
      </div>
    </Modal>
  );
};

export default EnrolDialog;
