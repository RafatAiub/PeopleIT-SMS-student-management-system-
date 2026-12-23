import { useEffect, useState } from 'react';
import { HandHeart, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useT, formatDate, formatNumber } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { useAnswerRsvp, useVolunteerSignup } from '@/hooks/useEvents';
import type { RsvpAnswer, SchoolEvent } from '@/api/event.api';

// event-rsvp: the audience member's side — answer Going / Maybe / Not going
// with a headcount, and sign up for a volunteer slot. Parents usually sign in
// with the student's login, so a student account answers for the family.

const ANSWERS: { value: RsvpAnswer; label: string }[] = [
  { value: 'GOING', label: 'Going' },
  { value: 'MAYBE', label: 'Maybe' },
  { value: 'NOT_GOING', label: 'Not going' },
];

export const ANSWER_LABEL: Record<RsvpAnswer, string> = { GOING: 'Going', MAYBE: 'Maybe', NOT_GOING: 'Not going' };

const clampCount = (v: string) => Math.max(0, Math.min(20, Math.floor(Number(v) || 0)));

export default function RsvpPanel({ event }: { event: SchoolEvent }) {
  const t = useT();
  const { user } = useAuthStore();
  const forFamily = user?.role === 'STUDENT' || user?.role === 'GUARDIAN';
  const info = event.rsvp;
  const mine = info?.mine ?? null;

  const [answer, setAnswer] = useState<RsvpAnswer | null>(mine?.answer ?? null);
  const [adults, setAdults] = useState(mine?.adults ?? 1);
  const [children, setChildren] = useState(mine?.children ?? 0);
  useEffect(() => {
    setAnswer(mine?.answer ?? null);
    setAdults(mine?.adults ?? 1);
    setChildren(mine?.children ?? 0);
  }, [mine?.answer, mine?.adults, mine?.children]);

  const save = useAnswerRsvp();
  const signup = useVolunteerSignup();
  const closed = !!info?.closed;
  const slots = event.volunteerSlots ?? [];
  // My own GOING headcount doesn't count against me when I change it.
  const othersGoing = (info?.goingHeadcount ?? 0) - (mine?.answer === 'GOING' ? mine.adults + mine.children : 0);
  const placesLeft = event.capacity != null ? Math.max(0, event.capacity - othersGoing) : null;
  const going = answer === 'GOING' || answer === 'MAYBE';
  const unchanged = !!mine && mine.answer === answer && (!going || (mine.adults === adults && mine.children === children));

  const submit = () => {
    if (!answer) return;
    save.mutate({ id: event.id, answer, adults: going ? adults : 0, children: going ? children : 0 });
  };

  return (
    <div className="space-y-5">
      {event.rsvpEnabled && (
        <section className="space-y-3" aria-labelledby={`rsvp-${event.id}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 id={`rsvp-${event.id}`} className="font-semibold text-slate-900 dark:text-white">
              {t('Will you come?')}
            </h4>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <Users className="w-3.5 h-3.5" aria-hidden />
              {event.capacity != null
                ? t('{going} of {capacity} places taken', { going: formatNumber(info?.goingHeadcount ?? 0), capacity: formatNumber(event.capacity) })
                : t('{going} people going', { going: formatNumber(info?.goingHeadcount ?? 0) })}
            </p>
          </div>

          {closed ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('Answers are closed.')} {mine && <>{t('Your answer')}: <strong>{t(ANSWER_LABEL[mine.answer])}</strong></>}
            </p>
          ) : (
            <>
              {event.rsvpDeadline && (
                <p className="text-xs text-slate-500">{t('Answer by {date}', { date: formatDate(event.rsvpDeadline, true) })}</p>
              )}
              {forFamily && <p className="text-xs text-slate-500">{t('You are answering for your family. Count everyone who will come.')}</p>}

              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Your answer')}>
                {ANSWERS.map((a) => {
                  const active = answer === a.value;
                  return (
                    <button
                      key={a.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setAnswer(a.value)}
                      className={`px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
                        active
                          ? 'bg-[#0a0a0a] text-white border-[#0a0a0a] dark:bg-white dark:text-[#0a0a0a] dark:border-white'
                          : 'bg-white dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/15 hover:border-slate-500'
                      }`}
                    >
                      {t(a.label)}
                    </button>
                  );
                })}
              </div>

              {going && (
                <div className="flex flex-wrap gap-4">
                  <label className="text-sm text-slate-700 dark:text-slate-300 space-y-1">
                    <span className="block">{t('Adults')}</span>
                    <input type="number" min={0} max={20} value={adults} onChange={(e) => setAdults(clampCount(e.target.value))} className="input-field w-24" />
                  </label>
                  <label className="text-sm text-slate-700 dark:text-slate-300 space-y-1">
                    <span className="block">{t('Children')}</span>
                    <input type="number" min={0} max={20} value={children} onChange={(e) => setChildren(clampCount(e.target.value))} className="input-field w-24" />
                  </label>
                </div>
              )}

              {answer === 'GOING' && placesLeft != null && adults + children > placesLeft && (
                <p className="text-sm text-[#dc2626]" role="alert">
                  {placesLeft === 0 ? t('Full: no places left') : t('Only {count} places left', { count: formatNumber(placesLeft) })}
                </p>
              )}

              <Button type="button" variant="brand" onClick={submit} isLoading={save.isPending} disabled={!answer || unchanged || (going && adults + children < 1)}>
                {mine ? t('Update answer') : t('Send answer')}
              </Button>
            </>
          )}
        </section>
      )}

      {slots.length > 0 && (
        <section className="space-y-2" aria-labelledby={`slots-${event.id}`}>
          <h4 id={`slots-${event.id}`} className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <HandHeart className="w-4 h-4" aria-hidden />
            {t('Volunteer')}
          </h4>
          <ul className="divide-y divide-slate-100 dark:divide-white/10 rounded-xl border border-slate-200 dark:border-white/10">
            {slots.map((s) => {
              const full = s.filled >= s.needed;
              return (
                <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{s.title}</p>
                    <p className="text-xs text-slate-500">{t('{filled} of {needed} filled', { filled: formatNumber(s.filled), needed: formatNumber(s.needed) })}</p>
                  </div>
                  {s.mine ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={signup.isPending}
                      onClick={() => signup.mutate({ id: event.id, slotId: s.id, join: false })}
                    >
                      {t('Cancel sign-up')}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={full || closed || signup.isPending}
                      onClick={() => signup.mutate({ id: event.id, slotId: s.id, join: true })}
                    >
                      {full ? t('Full') : t('Sign up')}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
