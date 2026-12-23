import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import { ArrowRight, Check, ClipboardCheck, FileText, LineChart, Users } from 'lucide-react';
import { useT } from '@/i18n';
import { C, Counter, EASE, Reveal, SectionHead, ZoomShot, useCalm, useIsDesktop, useType } from './kit';

// ════════════════════════════════════════════════════════════════════════════
// A. Complete school management: sticky screenshot that changes with the text
// ════════════════════════════════════════════════════════════════════════════

const STEPS = [
  {
    icon: Users,
    title: 'Every student in one place',
    body: 'Profiles, admission numbers, class and roll, guardians and documents. Search, filter, import from Excel and export.',
    shot: 'students',
    alt: 'The students list with admission number, class, roll and status',
  },
  {
    icon: ClipboardCheck,
    title: 'Attendance in a minute',
    body: 'Mark a class in a minute, by day or by week. Holidays and weekends lock themselves.',
    shot: 'tile-attendance',
    alt: 'The weekly attendance register with holidays locked',
  },
  {
    icon: FileText,
    title: 'Results and GPA worked out',
    body: 'Enter marks by subject. GPA and result cards are worked out for you.',
    shot: 'tile-result',
    alt: 'Exam results with total marks, percentage and grade for each student',
  },
  {
    icon: LineChart,
    title: 'Reports that answer questions',
    body: 'Collections, attendance and admissions by day, class or branch.',
    shot: 'analytics',
    alt: 'Analytics: collections, collection rate and outstanding fees with a daily chart',
  },
];

function Step({ i, active, onSeen }: { i: number; active: boolean; onSeen: (i: number) => void }) {
  const t = useT();
  const ty = useType();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { margin: '-45% 0px -45% 0px' });
  useEffect(() => {
    if (seen) onSeen(i);
  }, [seen, i, onSeen]);
  const s = STEPS[i];
  return (
    <div ref={ref} className="min-h-[68vh] flex items-center">
      <motion.div animate={{ opacity: active ? 1 : 0.35 }} transition={{ duration: 0.35 }}>
        <span
          className="w-11 h-11 rounded-full flex items-center justify-center transition-colors duration-300"
          style={{ background: active ? C.text : C.alt, color: active ? '#fff' : C.muted }}
        >
          <s.icon className="w-5 h-5" strokeWidth={1.75} aria-hidden />
        </span>
        <h3 className="mt-5 text-[26px] md:text-[32px] max-w-[18ch]" style={{ ...ty.h2, color: C.text }}>{t(s.title)}</h3>
        <p className="mt-4 text-[17px] max-w-[42ch]" style={{ ...ty.lead, color: C.text2 }}>{t(s.body)}</p>
      </motion.div>
    </div>
  );
}

export function SchoolShowcase() {
  const t = useT();
  const ty = useType();
  const desktop = useIsDesktop();
  const calm = useCalm();
  const [active, setActive] = useState(0);
  const onSeen = React.useCallback((i: number) => setActive(i), []);

  return (
    <section id="features" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-6">
        <SectionHead
          eyebrow="Complete school management"
          title={t('One app for the whole school day')}
          body={t('Students, attendance, exams and reports, the way your office and teachers already work.')}
        />

        {desktop ? (
          <div className="mt-6 grid grid-cols-[5fr_7fr] gap-16">
            <div>
              {STEPS.map((_, i) => (
                <Step key={i} i={i} active={active === i} onSeen={onSeen} />
              ))}
            </div>
            <div className="relative">
              <div className="sticky top-[16vh] h-[68vh] flex items-center">
                <div className="w-full">
                  {/* progress rail */}
                  <div className="mb-5 flex gap-2" aria-hidden>
                    {STEPS.map((_, i) => (
                      <span key={i} className="h-1 flex-1 rounded-full overflow-hidden" style={{ background: C.line }}>
                        <motion.span
                          className="block h-full rounded-full"
                          style={{ background: C.brand, transformOrigin: '0 50%' }}
                          animate={{ scaleX: i <= active ? 1 : 0 }}
                          transition={{ duration: 0.4, ease: EASE }}
                        />
                      </span>
                    ))}
                  </div>
                  <div className="relative rounded-[28px] p-4" style={{ background: C.alt }}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.div
                        key={STEPS[active].shot}
                        initial={calm ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(0 0 100% 0 round 20px)', scale: 1.03 }}
                        animate={calm ? { opacity: 1 } : { opacity: 1, clipPath: 'inset(0 0 0% 0 round 20px)', scale: 1 }}
                        exit={{ opacity: 0, transition: { duration: 0.2 } }}
                        transition={{ duration: 0.6, ease: EASE }}
                      >
                        <ZoomShot name={STEPS[active].shot} alt={t(STEPS[active].alt)} fit />
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-14 space-y-16">
            {STEPS.map((s, i) => (
              <Reveal key={s.shot} delay={0.02 * i}>
                <span className="w-11 h-11 rounded-full flex items-center justify-center" style={{ background: C.text, color: '#fff' }}>
                  <s.icon className="w-5 h-5" strokeWidth={1.75} aria-hidden />
                </span>
                <h3 className="mt-4 text-[24px]" style={{ ...ty.h2, color: C.text }}>{t(s.title)}</h3>
                <p className="mt-3 text-[16px]" style={{ ...ty.body, color: C.text2 }}>{t(s.body)}</p>
                <div className="mt-6">
                  <ZoomShot name={s.shot} alt={t(s.alt)} />
                </div>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// I. Finance and fee collection: a black "case card" with the demo school's
//    real numbers (read from the fees screenshot), red bars, big figures.
// ════════════════════════════════════════════════════════════════════════════

/** Figures shown on the demo school's Fees & Billing screenshot. */
const DEMO = { invoiced: 5658900, collected: 5095050, due: 563850, trx: 6 };

export function FinanceSection() {
  const t = useT();
  const ty = useType();
  const calm = useCalm();
  const money = (n: number) => `৳${ty.bn ? n.toLocaleString('bn-BD') : n.toLocaleString('en-IN')}`;
  const pct = (n: number) => Math.round((n / DEMO.invoiced) * 100);
  const facts = [
    { label: 'Collected', value: money(DEMO.collected), share: pct(DEMO.collected), note: 'of everything invoiced' },
    { label: t('Still due'), value: money(DEMO.due), share: pct(DEMO.due), note: 'of everything invoiced' },
  ];
  const bullets = ['Monthly and bulk invoicing', 'bKash and Nagad TrxID checking', 'Concessions, scholarships and late fines', 'Dues and defaulter lists', 'Ledger, cash book, income and expense'];

  return (
    <section id="finance" className="scroll-mt-20 py-12 md:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="rounded-[32px] overflow-hidden px-6 py-12 md:px-12 md:py-16" style={{ background: C.dark }}>
          <div className="grid lg:grid-cols-[5fr_7fr] gap-12 lg:gap-14 items-center">
            <div>
              <SectionHead
                dark
                eyebrow="Finance and fees"
                title={t('Collect fees without the queue')}
                body={t('Monthly invoices, counter collection, concessions and late fines. Parents pay by bKash or Nagad and send the TrxID; your office checks it and the receipt goes out.')}
              />
              <dl className="mt-10 space-y-7">
                {facts.map((f, i) => (
                  <div key={f.label}>
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-[15px]" style={{ color: C.darkText2 }}>{t(f.label)}</dt>
                      <dd className="text-[28px] md:text-[34px]" style={{ ...ty.h2, color: C.darkText, fontVariantNumeric: 'tabular-nums' }}>{f.value}</dd>
                    </div>
                    <div className="mt-3 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }} aria-hidden>
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: i === 0 ? C.brand : '#737373', transformOrigin: '0 50%' }}
                        initial={{ scaleX: calm ? f.share / 100 : 0 }}
                        whileInView={{ scaleX: f.share / 100 }}
                        viewport={{ once: true, margin: '-60px' }}
                        transition={{ duration: 1, ease: EASE, delay: 0.2 + i * 0.15 }}
                      />
                    </div>
                    <p className="mt-2 text-sm" style={{ color: C.darkText2 }}>
                      <Counter to={f.share} />% {t(f.note)}
                    </p>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-4 pt-1">
                  <dt className="text-[15px]" style={{ color: C.darkText2 }}>{t('bKash and Nagad TrxIDs waiting to be checked')}</dt>
                  <dd className="text-[28px] md:text-[34px]" style={{ ...ty.h2, color: C.darkText }}><Counter to={DEMO.trx} /></dd>
                </div>
              </dl>
              <p className="mt-6 text-xs" style={{ color: '#737373' }}>{t('From the demo school')}</p>
            </div>

            {/* The visible parent watches the viewport; a fully clipped child never "intersects". */}
            <motion.div initial="hidden" whileInView="shown" viewport={{ once: true, margin: '-120px' }}>
              <motion.div
                variants={{
                  hidden: calm ? { opacity: 0 } : { clipPath: 'inset(0 100% 0 0 round 24px)' },
                  shown: calm ? { opacity: 1 } : { clipPath: 'inset(0 0% 0 0 round 24px)' },
                }}
                transition={{ duration: 1.1, ease: EASE }}
              >
                <ZoomShot dark name="fees-overview" alt={t('Fees and billing: total invoiced, collected, outstanding and overdue, with the invoice list')} />
              </motion.div>
            </motion.div>
          </div>
        </div>

        <div className="mt-6 grid md:grid-cols-[7fr_5fr] gap-3">
          <Reveal className="rounded-[24px] p-6 md:p-8 border border-[#e8e8e8]">
            <ul className="flex flex-wrap gap-2">
              {bullets.map((b) => (
                <li key={b} className="inline-flex items-center gap-2 h-10 px-4 rounded-full text-[14px]" style={{ background: C.alt, color: C.text }}>
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} style={{ color: C.brand }} aria-hidden />
                  {t(b)}
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1} className="rounded-[24px] p-6 md:p-8 border border-[#e8e8e8]">
            <div style={{ background: 'transparent' }}>
              <p className="text-[15px] font-medium" style={{ color: C.text }}>{t('No payment gateway in between')}</p>
              <p className="mt-1 text-[15px]" style={{ ...ty.body, color: C.text2 }}>{t('Parents pay straight to your own bKash or Nagad number.')}</p>
              <a href="#modules" className="group mt-4 inline-flex items-center gap-1.5 text-[15px] font-medium transition-colors duration-200 hover:text-[#e5241d]" style={{ color: C.text }}>
                {t('See all features')} <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-[3px]" strokeWidth={1.75} aria-hidden />
              </a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
