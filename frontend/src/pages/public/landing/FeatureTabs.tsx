import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BookOpenText, CalendarCheck2, ClipboardList, Lock, MessageSquareText, ReceiptText } from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, SectionTitle, Shot, Tick, Window } from './kit';

type TabKey = 'attendance' | 'fees' | 'exams' | 'parents' | 'hifz';

const TABS: Array<{ key: TabKey; icon: React.ElementType; title: string; body: string }> = [
  { key: 'attendance', icon: CalendarCheck2, title: 'Attendance', body: 'Mark a class in a minute, by day or by week. Holidays and weekends lock themselves.' },
  { key: 'fees', icon: ReceiptText, title: 'Fees', body: 'Parents send a bKash or Nagad TrxID, your office checks it, the receipt is issued.' },
  { key: 'exams', icon: ClipboardList, title: 'Exams', body: 'Enter marks by subject. GPA and result cards are worked out for you.' },
  { key: 'parents', icon: MessageSquareText, title: 'Parent SMS', body: 'Absence alerts, fee reminders and notices reach every guardian in Bangla or English.' },
  { key: 'hifz', icon: BookOpenText, title: 'Hifz', body: 'Sabaq, Sabqi and Manzil every day, with para progress for each student.' },
];

const ROTATE_MS = 6500;

// ── Previews ────────────────────────────────────────────────────────────────

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } } };

function ExamsPreview() {
  const t = useT();
  const subjects = [
    { s: 'Bangla', m: 86 },
    { s: 'English', m: 78 },
    { s: 'Mathematics', m: 92 },
    { s: 'Science', m: 81 },
    { s: 'Islamic Studies', m: 95 },
  ];
  return (
    <div className="p-5 grid sm:grid-cols-[1fr_160px] gap-6 items-start">
      <motion.ul variants={stagger} initial="hidden" animate="show" className="space-y-3">
        {subjects.map((x) => (
          <motion.li key={x.s} variants={item}>
            <div className="flex justify-between text-sm">
              <span style={{ color: C.text }}>{t(x.s)}</span>
              <span className="font-mono tabular-nums text-xs" style={{ color: C.text2 }}>{x.m}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: C.raised }}>
              <motion.div className="h-full rounded-full origin-left" style={{ background: x.m >= 90 ? C.button : '#b8ab98' }} initial={{ scaleX: 0 }} animate={{ scaleX: x.m / 100 }} transition={{ duration: 0.8, ease: EASE, delay: 0.2 }} />
            </div>
          </motion.li>
        ))}
      </motion.ul>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: EASE, delay: 0.4 }}
        className="rounded-xl p-4 text-center"
        style={{ background: C.raised }}
      >
        <p className="text-xs" style={{ color: C.muted }}>{t('Half-yearly exam')}</p>
        <p className="mt-2 text-[40px] leading-none" style={{ fontFamily: "'Instrument Serif', Georgia, serif", color: C.text }}>4.83</p>
        <p className="mt-1 text-xs" style={{ color: C.text2 }}>GPA · A</p>
        <p className="mt-3 text-[11px]" style={{ color: C.muted }}>{t('Position 3 of 34')}</p>
      </motion.div>
    </div>
  );
}

function ParentsPreview() {
  const t = useT();
  const msgs = [
    { time: '08:12', text: 'Nusrat Jahan was absent today. Al-Noor Model Madrasa' },
    { time: '10:30', text: 'December fee ৳1,500 is due on 10 Dec. Pay by bKash and send the TrxID.' },
    { time: '16:05', text: 'Half-yearly results are published. Sign in to see the result card.' },
  ];
  return (
    <div className="p-5">
      <motion.div variants={{ hidden: {}, show: { transition: { staggerChildren: 0.45 } } }} initial="hidden" animate="show" className="space-y-3 max-w-md">
        {msgs.map((m) => (
          <motion.div key={m.time} variants={{ hidden: { opacity: 0, y: 12, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 260, damping: 24 } } }} className="flex gap-3">
            <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center" style={{ background: C.accentSoft }}>
              <MessageSquareText className="w-4 h-4" strokeWidth={1.5} style={{ color: C.accentInk }} />
            </span>
            <div className="rounded-2xl rounded-tl-md px-4 py-2.5" style={{ background: C.raised }}>
              <p className="text-sm leading-snug" style={{ color: C.text }}>{t(m.text)}</p>
              <p className="mt-1 text-[11px] font-mono" style={{ color: C.muted }}>{m.time} · SMS</p>
            </div>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}

const AttendanceShot = () => {
  const t = useT();
  return <Shot src="attendance" alt={t('The weekly attendance register with holidays locked')} />;
};
const FeesShot = () => {
  const t = useT();
  return <Shot src="fees" alt={t('Fees and billing: invoices, collected, outstanding and bKash / Nagad TrxIDs to check')} />;
};
const HifzShot = () => {
  const t = useT();
  return <Shot src="hifz" alt={t('The Hifz daily sheet: Sabaq, Sabqi and Manzil for each student')} />;
};

const PREVIEW: Record<TabKey, React.FC> = {
  attendance: AttendanceShot,
  fees: FeesShot,
  exams: ExamsPreview,
  parents: ParentsPreview,
  hifz: HifzShot,
};

export function FeatureTabs() {
  const t = useT();
  const reduce = useReducedMotion();
  const [active, setActive] = useState<TabKey>('attendance');
  const [auto, setAuto] = useState(!reduce);

  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => {
      const i = TABS.findIndex((x) => x.key === active);
      setActive(TABS[(i + 1) % TABS.length].key);
    }, ROTATE_MS);
    return () => clearTimeout(id);
  }, [active, auto]);

  const Preview = PREVIEW[active];
  const activeTab = TABS.find((x) => x.key === active)!;

  return (
    <section id="features" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <SectionTitle
          eyebrow={t('What it does')}
          title={t('One app for the whole school day')}
          body={t('Click through the parts your office, teachers and parents use every day.')}
        />

        <div className="mt-12 grid lg:grid-cols-[320px_1fr] gap-8 items-start">
          <div role="tablist" aria-label={t('Features')} className="flex lg:flex-col gap-1 overflow-x-auto -mx-6 px-6 lg:mx-0 lg:px-0 pb-2 lg:pb-0">
            {TABS.map((tab) => {
              const on = tab.key === active;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={on}
                  onClick={() => {
                    setActive(tab.key);
                    setAuto(false);
                  }}
                  className="relative text-left shrink-0 lg:shrink rounded-xl px-4 py-3 cursor-pointer transition-colors duration-150 focus-visible:outline focus-visible:outline-2"
                  style={{ outlineColor: C.button }}
                >
                  {on && (
                    <motion.span
                      layoutId="feature-tab-bg"
                      className="absolute inset-0 rounded-xl"
                      style={{ background: C.card, border: `1px solid ${C.line}`, boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className="relative flex items-center gap-3">
                    <tab.icon className="w-[18px] h-[18px]" strokeWidth={1.5} style={{ color: on ? C.button : C.muted }} aria-hidden />
                    <span className="text-[15px] font-medium whitespace-nowrap" style={{ color: on ? C.text : C.text2 }}>{t(tab.title)}</span>
                  </span>
                  <span className="relative hidden lg:block">
                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.span
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.3, ease: EASE }}
                          className="block overflow-hidden"
                        >
                          <span className="block pt-2 pl-[30px] text-sm leading-[1.6]" style={{ color: C.text2 }}>{t(tab.body)}</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                    {on && auto && (
                      <span className="block mt-3 ml-[30px] h-0.5 rounded-full overflow-hidden" style={{ background: C.raised }}>
                        <motion.span
                          key={active}
                          className="block h-full origin-left"
                          style={{ background: C.accent }}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: ROTATE_MS / 1000, ease: 'linear' }}
                        />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div>
            <p className="lg:hidden mb-4 text-sm leading-[1.6]" style={{ color: C.text2 }}>{t(activeTab.body)}</p>
            <Window title={`PeopleNIT SMS · ${t(activeTab.title)}`}>
              <div className="min-h-[340px]" role="tabpanel" aria-label={t(activeTab.title)}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE }}
                  >
                    <Preview />
                  </motion.div>
                </AnimatePresence>
              </div>
            </Window>
          </div>
        </div>
      </div>
    </section>
  );
}
