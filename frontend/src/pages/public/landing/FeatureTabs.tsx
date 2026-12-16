import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BookOpenText, CalendarCheck2, ClipboardList, Lock, MessageSquareText, ReceiptText } from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, SectionTitle, Tick, Window } from './kit';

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

function AttendancePreview() {
  const t = useT();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const names = ['Ayesha Rahman', 'Tanvir Hossain', 'Nusrat Jahan', 'Arif Chowdhury', 'Sumaiya Akter'];
  const grid = [
    'PPPPP--',
    'PPLPP--',
    'PAPPA--',
    'PPPPP--',
    'PPPLP--',
  ];
  return (
    <div className="p-5">
      <div className="grid grid-cols-[1fr_repeat(7,40px)] gap-y-1 items-center text-xs">
        <span />
        {days.map((d, i) => (
          <span key={d} className="text-center font-mono" style={{ color: i >= 5 ? C.accentInk : C.muted }}>{t(d)}</span>
        ))}
      </div>
      <motion.div variants={stagger} initial="hidden" animate="show" className="mt-2">
        {names.map((n, r) => (
          <motion.div key={n} variants={item} className="grid grid-cols-[1fr_repeat(7,40px)] items-center h-10 text-sm" style={{ borderTop: `1px solid ${C.line}` }}>
            <span className="truncate pr-2" style={{ color: C.text }}>{n}</span>
            {grid[r].split('').map((s, c) => (
              <span key={c} className="flex justify-center">
                {s === '-' ? (
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.5} style={{ color: '#c9bfb1' }} />
                ) : s === 'P' ? (
                  <Tick draw delay={0.15 + r * 0.06 + c * 0.03} />
                ) : (
                  <span className="text-xs font-mono font-medium" style={{ color: s === 'A' ? C.bad : C.text2 }}>{s}</span>
                )}
              </span>
            ))}
          </motion.div>
        ))}
      </motion.div>
      <p className="mt-4 text-xs flex items-center gap-2" style={{ color: C.muted }}>
        <Lock className="w-3.5 h-3.5" strokeWidth={1.5} /> {t('Friday and Saturday are weekly holidays')}
      </p>
    </div>
  );
}

function FeesPreview() {
  const t = useT();
  const rows = [
    { name: 'Ayesha Rahman', amt: '৳1,500', status: 'Paid', c: C.ok, bg: C.okSoft },
    { name: 'Tanvir Hossain', amt: '৳1,500', status: 'Partial', c: '#a16207', bg: '#fef3c7' },
    { name: 'Nusrat Jahan', amt: '৳1,500', status: 'Overdue', c: C.bad, bg: '#fee2e2' },
    { name: 'Arif Chowdhury', amt: '৳1,500', status: 'Paid', c: C.ok, bg: C.okSoft },
  ];
  const [approved, setApproved] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setApproved(true), 1600);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="p-5 grid sm:grid-cols-[1fr_220px] gap-4">
      <motion.ul variants={stagger} initial="hidden" animate="show">
        {rows.map((r) => (
          <motion.li key={r.name} variants={item} className="h-11 flex items-center gap-3 text-sm" style={{ borderBottom: `1px solid ${C.line}` }}>
            <span className="flex-1 truncate" style={{ color: C.text }}>{r.name}</span>
            <span className="font-mono tabular-nums text-xs" style={{ color: C.text2 }}>{r.amt}</span>
            <span className="w-20 text-center text-[11px] font-medium rounded-md py-0.5" style={{ color: r.c, background: r.bg }}>{t(r.status)}</span>
          </motion.li>
        ))}
      </motion.ul>
      <motion.div
        initial={{ opacity: 0, x: 12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: EASE, delay: 0.3 }}
        className="rounded-xl p-4 self-start"
        style={{ background: '#fffdf8', border: `1px solid ${C.line}` }}
      >
        <p className="text-xs font-medium" style={{ color: C.text2 }}>{t('TrxID to check')}</p>
        <p className="mt-2 text-sm" style={{ color: C.text }}>Tanvir Hossain · ৳750</p>
        <p className="text-[11px] font-mono" style={{ color: C.muted }}>Nagad · 7HXQ29LMDA</p>
        <div className="mt-3 h-9 rounded-lg flex items-center justify-center text-sm font-medium transition-colors duration-300" style={{ background: approved ? C.okSoft : C.button, color: approved ? C.ok : '#fff' }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={String(approved)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="inline-flex items-center gap-1.5">
              {approved ? <><Tick draw className="w-4 h-4" /> {t('Approved')}</> : t('Approve')}
            </motion.span>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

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

function HifzPreview() {
  const t = useT();
  return (
    <div className="p-5">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium" style={{ color: C.text }}>Abdullah Karim · {t('Hifz progress')}</p>
        <p className="text-xs font-mono" style={{ color: C.muted }}>{t('{n} of 30 paras', { n: 11 })}</p>
      </div>
      <div className="mt-4 grid grid-cols-10 gap-1.5">
        {Array.from({ length: 30 }, (_, i) => {
          const para = 30 - i;
          const done = para >= 20;
          const current = para === 19;
          return (
            <motion.div
              key={para}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, ease: EASE, delay: i * 0.025 }}
              className="h-8 rounded-md flex items-center justify-center text-[11px] font-mono tabular-nums"
              style={{ background: done ? C.text : current ? C.accentSoft : C.raised, color: done ? '#fdfbf7' : current ? C.accentInk : C.muted, border: current ? `1px solid ${C.accent}` : undefined }}
            >
              {para}
            </motion.div>
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
        {[
          { k: 'Sabaq', v: 'An-Naba 1–16' },
          { k: 'Sabqi', v: 'Para 20' },
          { k: 'Manzil', v: 'Para 27–28' },
        ].map((x) => (
          <div key={x.k} className="rounded-lg p-2.5" style={{ background: C.raised }}>
            <p style={{ color: C.muted }}>{t(x.k)}</p>
            <p className="mt-0.5 flex items-center gap-1" style={{ color: C.text }}><Tick className="w-3.5 h-3.5" /> {x.v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const PREVIEW: Record<TabKey, React.FC> = {
  attendance: AttendancePreview,
  fees: FeesPreview,
  exams: ExamsPreview,
  parents: ParentsPreview,
  hifz: HifzPreview,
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
