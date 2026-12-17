import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import { ArrowRight, Check, ClipboardCheck, FileText, LineChart, Users } from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, Reveal, SectionHead, Shot, ZoomShot, useCalm, useIsDesktop, useType } from './kit';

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
          className="w-11 h-11 rounded-xl flex items-center justify-center transition-colors duration-300"
          style={{ background: active ? C.accentSoft : '#f5f5f4', color: active ? C.button : C.muted }}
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
      <div className="mx-auto max-w-6xl px-6">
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
                <div className="w-full lg:-mr-[120px] lg:w-[calc(100%+120px)]">
                  {/* progress rail */}
                  <div className="mb-5 flex gap-2" aria-hidden>
                    {STEPS.map((_, i) => (
                      <span key={i} className="h-1 flex-1 rounded-full overflow-hidden" style={{ background: C.line }}>
                        <motion.span
                          className="block h-full rounded-full"
                          style={{ background: C.button, transformOrigin: '0 50%' }}
                          animate={{ scaleX: i <= active ? 1 : 0 }}
                          transition={{ duration: 0.4, ease: EASE }}
                        />
                      </span>
                    ))}
                  </div>
                  <div className="relative">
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
                <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: C.accentSoft, color: C.button }}>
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
// I. Finance and fee collection: screenshot wipes in, payments card floats
// ════════════════════════════════════════════════════════════════════════════

export function FinanceSection() {
  const t = useT();
  const ty = useType();
  const calm = useCalm();
  const bullets = ['Monthly and bulk invoicing', 'bKash and Nagad TrxID checking', 'Concessions, scholarships and late fines', 'Dues and defaulter lists', 'Ledger, cash book, income and expense'];

  return (
    <section id="finance" className="scroll-mt-20 py-24 md:py-32 overflow-hidden" style={{ background: C.alt, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
      <div className="mx-auto max-w-6xl px-6 grid lg:grid-cols-[7fr_5fr] gap-14 lg:gap-16 items-center">
        <div className="relative order-2 lg:order-1 lg:-ml-[140px]">
          {/* The visible parent watches the viewport; a fully clipped child never "intersects". */}
          <motion.div initial="hidden" whileInView="shown" viewport={{ once: true, margin: '-120px' }}>
            <motion.div
              variants={{
                hidden: calm ? { opacity: 0 } : { clipPath: 'inset(0 100% 0 0 round 20px)' },
                shown: calm ? { opacity: 1 } : { clipPath: 'inset(0 0% 0 0 round 20px)' },
              }}
              transition={{ duration: 1.1, ease: EASE }}
            >
              <ZoomShot name="fees-overview" alt={t('Fees and billing: total invoiced, collected, outstanding and overdue, with the invoice list')} />
            </motion.div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-120px' }}
            transition={{ duration: 0.5, ease: EASE, delay: 0.8 }}
            className="hidden md:block absolute -right-6 lg:-right-12 -bottom-24 w-[250px] z-10">
            <div className="rounded-2xl overflow-hidden bg-white" style={{ border: `1px solid ${C.line}`, boxShadow: '0 30px 60px -20px rgba(12,10,9,0.35)' }}>
              <Shot name="dash-payments" alt={t('Parent bKash and Nagad payments waiting for the office to check')} />
            </div>
          </motion.div>
        </div>

        <div className="order-1 lg:order-2">
          <SectionHead
            eyebrow="Finance and fees"
            title={t('Collect fees without the queue')}
            body={t('Monthly invoices, counter collection, concessions and late fines. Parents pay by bKash or Nagad and send the TrxID; your office checks it and the receipt goes out.')}
          />
          <ul className="mt-8 space-y-3.5">
            {bullets.map((b, i) => (
              <motion.li
                key={b}
                initial={{ opacity: 0, x: 16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.45, ease: EASE, delay: 0.1 + i * 0.07 }}
                className="flex gap-3 text-[16px]"
                style={{ ...ty.body, color: C.text }}
              >
                <span className="mt-1 w-5 h-5 rounded-full shrink-0 flex items-center justify-center" style={{ background: C.accentSoft }}>
                  <Check className="w-3 h-3" strokeWidth={2.5} style={{ color: C.button }} aria-hidden />
                </span>
                {t(b)}
              </motion.li>
            ))}
          </ul>
          <Reveal delay={0.3}>
            <div className="mt-8 rounded-xl px-4 py-3 text-sm" style={{ background: '#fff', border: `1px solid ${C.line}`, color: C.text2 }}>
              <span className="block text-[14px] font-medium" style={{ color: C.text }}>{t('No payment gateway in between')}</span>
              <span className="mt-1 block" style={ty.body}>{t('Parents pay straight to your own bKash or Nagad number.')}</span>
            </div>
            <a href="#modules" className="mt-6 inline-flex items-center gap-1.5 text-[15px] font-medium transition-colors duration-150 hover:text-[#9a3f06]" style={{ color: C.button }}>
              {t('See all features')} <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden />
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
