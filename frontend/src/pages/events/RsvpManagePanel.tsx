import { useState } from 'react';
import { Download, BellRing } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui';
import { useT, formatDate, formatNumber } from '@/i18n';
import { useEventRsvps, useRsvpReminder } from '@/hooks/useEvents';
import { eventApi, type SchoolEvent } from '@/api/event.api';
import { ANSWER_LABEL } from './RsvpPanel';

// event-rsvp: staff view of one event's answers — counts, the list, volunteer
// slots, CSV download and a reminder to those who have not answered.

const ROLE_LABEL: Record<string, string> = {
  STUDENT: 'Student account',
  GUARDIAN: 'Guardian',
  TEACHER: 'Teacher',
  ACCOUNTANT: 'Staff',
  LIBRARIAN: 'Staff',
  TRANSPORT_OFFICER: 'Staff',
  MANAGEMENT: 'Staff',
};

export default function RsvpManagePanel({ event }: { event: SchoolEvent }) {
  const t = useT();
  const { data, isLoading, isError, refetch } = useEventRsvps(event.id);
  const remind = useRsvpReminder();
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      await eventApi.downloadRsvpCsv(event.id);
    } catch {
      toast.error(t('Could not download the list.'));
    } finally {
      setDownloading(false);
    }
  };

  if (isError) return <ErrorState message={t('Could not load answers.')} onRetry={() => refetch()} />;
  if (isLoading || !data) return <p className="text-sm text-slate-500">{t('Loading…')}</p>;

  const s = data.summary;
  const tiles: { label: string; value: string; hint?: string }[] = [
    { label: t('Going'), value: formatNumber(s.going), hint: t('{count} families', { count: formatNumber(s.families) }) },
    { label: t('Maybe'), value: formatNumber(s.maybe) },
    { label: t('Not going'), value: formatNumber(s.notGoing) },
    { label: t('No answer'), value: formatNumber(s.noAnswer) },
    {
      label: t('Headcount'),
      value: s.capacity != null ? `${formatNumber(s.headcount)} / ${formatNumber(s.capacity)}` : formatNumber(s.headcount),
      hint: t('{adults} adults, {children} children', { adults: formatNumber(s.adults), children: formatNumber(s.children) }),
    },
  ];

  return (
    <div className="space-y-5">
      {!event.rsvpEnabled && <p className="text-sm text-slate-500">{t('RSVP is off for this event. Turn it on in Edit event.')}</p>}

      <dl className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-slate-200 dark:border-white/10 p-3">
            <dt className="text-xs text-slate-500">{tile.label}</dt>
            <dd className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">{tile.value}</dd>
            {tile.hint && <dd className="text-[11px] text-slate-500">{tile.hint}</dd>}
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" onClick={() => remind.mutate(event.id)} isLoading={remind.isPending} disabled={!event.rsvpEnabled || s.noAnswer === 0 || !!event.rsvp?.closed}>
          <BellRing className="w-4 h-4" aria-hidden />
          {t('Remind those who have not answered')}
        </Button>
        <Button type="button" variant="secondary" onClick={download} isLoading={downloading} disabled={data.rows.length === 0}>
          <Download className="w-4 h-4" aria-hidden />
          {t('Download CSV')}
        </Button>
      </div>

      {data.rows.length === 0 ? (
        <p className="text-sm text-slate-500">{t('No answers yet.')}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-white/5 text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">{t('Name')}</th>
                <th className="px-3 py-2 font-medium">{t('Answer')}</th>
                <th className="px-3 py-2 font-medium text-right">{t('Adults')}</th>
                <th className="px-3 py-2 font-medium text-right">{t('Children')}</th>
                <th className="px-3 py-2 font-medium hidden sm:table-cell">{t('Answered')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/10">
              {data.rows.map((r) => (
                <tr key={r.userId}>
                  <td className="px-3 py-2">
                    <span className="font-medium text-slate-900 dark:text-white">{r.name}</span>
                    <span className="block text-[11px] text-slate-500">
                      {t(ROLE_LABEL[r.role] ?? r.role)}
                      {r.studentCode ? ` · ${r.studentCode}` : ''}
                      {r.phone ? ` · ${r.phone}` : ''}
                    </span>
                  </td>
                  <td className="px-3 py-2">{t(ANSWER_LABEL[r.answer])}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.adults)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.children)}</td>
                  <td className="px-3 py-2 text-xs text-slate-500 hidden sm:table-cell">{formatDate(r.updatedAt, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.slots.length > 0 && (
        <section className="space-y-2">
          <h4 className="font-semibold text-slate-900 dark:text-white">{t('Volunteers')}</h4>
          <ul className="space-y-2">
            {data.slots.map((slot) => (
              <li key={slot.id} className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2">
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {slot.title}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    {t('{filled} of {needed} filled', { filled: formatNumber(slot.filled), needed: formatNumber(slot.needed) })}
                  </span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {slot.volunteers.length === 0 ? t('Nobody yet') : slot.volunteers.map((v) => (v.phone ? `${v.name} (${v.phone})` : v.name)).join(', ')}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
