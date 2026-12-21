import React from 'react';
import toast from 'react-hot-toast';
import { Layers } from 'lucide-react';
import { Button, Select } from '@/components/ui';
import { formatNumber, useT } from '@/i18n';
import { useModuleEnabled } from '@/hooks/useModules';
import { useCan } from '@/hooks/usePermissions';
import { MODULE_KEY, apiMessage, useBatches, useEnquiryEnrol } from './coaching.api';

// =============================================================================
// Coaching → "Enrol into batch" inside the admission enquiry drawer. The first
// time it creates the student from the enquiry; later it reuses that student,
// so one lead can join several batches. Hidden while coaching mode is off.
// =============================================================================

export const EnquiryEnrolSection: React.FC<{ enquiryId: string; onDone?: () => void }> = ({ enquiryId, onDone }) => {
  const t = useT();
  const on = useModuleEnabled(MODULE_KEY);
  const canEnrol = useCan('coaching', 'create');
  const batches = useBatches('active');
  const enrol = useEnquiryEnrol();
  const [batchId, setBatchId] = React.useState('');
  if (!on || !canEnrol) return null;

  const submit = () =>
    enrol.mutate(
      { enquiryId, batchId },
      {
        onSuccess: (res) => {
          const n = res?.invoices?.length ?? 0;
          toast.success(n ? t('Enrolled. {n} invoices created.', { n: formatNumber(n) }) : t('Enrolled'));
          setBatchId('');
          onDone?.();
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not enrol. Please try again.'))),
      },
    );

  return (
    <section className="border-t border-slate-100 dark:border-white/6 pt-4 space-y-3">
      <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400">{t('Enrol into batch')}</h3>
      <p className="text-xs text-slate-500">{t('Creates the student from this enquiry (first time only), enrols them and bills the course fee.')}</p>
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label={t('Batch')}
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
          placeholder={t('Choose a batch')}
          containerClassName="flex-1 min-w-[12rem]"
          options={(batches.data ?? []).map((b) => ({
            value: b.id,
            label: `${b.name} · ${b.course}${b.seatsLeft === 0 ? ` (${t('Full')})` : ''}`,
            disabled: b.seatsLeft === 0,
          }))}
        />
        <Button size="sm" variant="primary" leftIcon={<Layers className="w-4 h-4" />} disabled={!batchId} isLoading={enrol.isPending} onClick={submit}>
          {t('Enrol')}
        </Button>
      </div>
    </section>
  );
};

export default EnquiryEnrolSection;
