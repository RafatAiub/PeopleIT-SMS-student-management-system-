import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, BookOpenText, HandCoins, HeartHandshake, Minus, Plus } from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, Eyebrow, Phone, PrimaryButton, Reveal, SecondaryButton, SectionHead, Shot, useCalm, useType } from './kit';

// ── Parents and Madrasa, side by side ───────────────────────────────────────

export function ParentsAndMadrasa() {
  const t = useT();
  const ty = useType();
  const [on, setOn] = useState(true);
  const calm = useCalm();
  const phones = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: phones, offset: ['start end', 'end start'] });
  const yBack = useTransform(scrollYProgress, [0, 1], calm ? [0, 0] : [40, -30]);
  const yFront = useTransform(scrollYProgress, [0, 1], calm ? [0, 0] : [110, -60]);
  const extra = [
    { icon: BookOpenText, label: 'Hifz' },
    { icon: HeartHandshake, label: 'Character' },
    { icon: HandCoins, label: 'Donations' },
  ];
  const base = ['Students', 'Attendance', 'Fees', 'Exams'];

  return (
    <section id="madrasa" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6 grid lg:grid-cols-2 gap-4">
        {/* Parents */}
        <Reveal className="h-full">
          <article className="h-full rounded-[28px] overflow-hidden flex flex-col" style={{ background: C.alt, border: `1px solid ${C.line}` }}>
            <div className="p-8 md:p-10 pb-0">
              <Eyebrow>{t('For parents')}</Eyebrow>
              <h3 className="mt-4 text-[26px] md:text-[32px] max-w-[18ch]" style={{ ...ty.h2, color: C.text }}>
                {t('Parents follow everything on their phone')}
              </h3>
              <p className="mt-4 text-[16px] max-w-[46ch]" style={{ ...ty.body, color: C.text2 }}>
                {t('No extra accounts. Parents sign in with the student ID and password and see attendance, dues, results and Hifz progress, in Bangla or English.')}
              </p>
            </div>
            <div ref={phones} className="relative mt-10 h-[320px] sm:h-[380px] md:h-[420px] overflow-hidden">
              <motion.div style={{ y: yBack }} className="absolute left-1/2 top-0 -translate-x-[80%] md:-translate-x-[95%]">
                <Phone name="phone-portal" alt={t('The parent and student home on a phone: attendance, fees due, assignments and character badges')} className="w-[160px] sm:w-[200px] md:w-[240px]" />
              </motion.div>
              <motion.div style={{ y: yFront }} className="absolute left-1/2 top-12 -translate-x-[8%] md:-translate-x-[2%]">
                <Phone name="phone-fees" alt={t('My fees on a phone, with paid invoices and payment history')} className="w-[160px] sm:w-[200px] md:w-[240px]" />
              </motion.div>
            </div>
          </article>
        </Reveal>

        {/* Madrasa mode */}
        <Reveal delay={0.06} className="h-full">
          <article className="h-full rounded-[28px] overflow-hidden flex flex-col" style={{ background: C.alt, border: `1px solid ${C.line}` }}>
            <div className="p-8 md:p-10">
              <Eyebrow>{t('Madrasa mode')}</Eyebrow>
              <h3 className="mt-4 text-[26px] md:text-[32px] max-w-[18ch]" style={{ ...ty.h2, color: C.text }}>
                {t('One switch turns it into a madrasa system')}
              </h3>
              <p className="mt-4 text-[16px] max-w-[46ch]" style={{ ...ty.body, color: C.text2 }}>
                {t('Hifz tracking, character records and donations appear next to the general subjects. Turn it off and they are gone. Try it.')}
              </p>

              <div className="mt-8 rounded-2xl p-2 bg-white" style={{ border: `1px solid ${C.line}`, boxShadow: '0 1px 2px rgba(12,10,9,0.06)' }}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => setOn((v) => !v)}
                  className="w-full flex items-center justify-between rounded-xl px-4 h-14 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c2550a]"
                  style={{ background: C.alt }}
                >
                  <span className="text-[15px] font-medium" style={{ color: C.text }}>{t('Madrasa mode')}</span>
                  <span className="relative w-11 h-6 rounded-full transition-colors duration-200" style={{ background: on ? C.button : '#d6d3d1' }}>
                    <motion.span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow" animate={{ left: on ? 22 : 2 }} transition={{ type: 'spring', stiffness: 500, damping: 34 }} />
                  </span>
                </button>
                <ul className="mt-1">
                  {base.map((b) => (
                    <li key={b} className="h-10 px-4 flex items-center text-sm" style={{ color: C.text2 }}>{t(b)}</li>
                  ))}
                  <AnimatePresence initial={false}>
                    {on &&
                      extra.map((x, i) => (
                        <motion.li
                          key={x.label}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 40, transition: { duration: 0.25, ease: EASE, delay: i * 0.04 } }}
                          exit={{ opacity: 0, height: 0, transition: { duration: 0.15 } }}
                          className="px-4 flex items-center gap-2.5 text-sm font-medium overflow-hidden rounded-lg"
                          style={{ color: C.accentInk, background: C.accentSoft }}
                        >
                          <x.icon className="w-4 h-4" strokeWidth={1.75} aria-hidden /> {t(x.label)}
                        </motion.li>
                      ))}
                  </AnimatePresence>
                </ul>
              </div>
            </div>
            <div className="relative mt-auto h-[200px] overflow-hidden">
              <div className="absolute left-8 md:left-10 top-0 w-[620px] max-w-none rounded-tl-xl overflow-hidden" style={{ border: `1px solid ${C.line}`, borderRight: 'none', borderBottom: 'none', boxShadow: '0 12px 32px -12px rgba(12,10,9,0.18)' }}>
                <Shot name="tile-hifz" alt={t('The Hifz daily sheet: Sabaq, Sabqi and Manzil for each student')} />
              </div>
            </div>
          </article>
        </Reveal>
      </div>
    </section>
  );
}

// ── FAQ: heading stays in place on the left ─────────────────────────────────

const FAQ = [
  { q: 'Does it work in Bangla?', a: 'Yes. Every screen can switch between Bangla and English, and each person chooses their own.' },
  { q: 'Can parents pay with bKash or Nagad?', a: 'Yes. Parents pay to your own bKash or Nagad number and enter the TrxID. Your staff check it and the receipt is issued.' },
  { q: 'Do parents need a separate account?', a: "No. Parents sign in with their child's student ID and password." },
  { q: 'Is it suitable for a madrasa?', a: 'Yes. Madrasa mode adds Hifz tracking (Sabaq, Sabqi, Manzil and para progress), character records and donations.' },
  { q: 'What can the AI do, and what does it cost?', a: 'It flags students who may need help, drafts messages and report-card comments, forecasts admissions and answers questions from your own knowledge base. Each AI task can be switched on or off, with a monthly limit you set.' },
  { q: 'Can we run our school website from it?', a: 'Yes. Build pages, publish notices, results and admission circulars, connect your own domain, and add a shop or online courses if you need them.' },
  { q: 'Can teachers use it on a phone?', a: 'Yes. Attendance, marks and Hifz lessons all work on a mobile browser.' },
  { q: 'Is our data kept separate from other schools?', a: "Yes. Each institution's data is kept separate, and staff only see what their role allows." },
];

export function Faq() {
  const t = useT();
  const ty = useType();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-20 py-24 md:py-32" style={{ background: C.alt, borderTop: `1px solid ${C.line}` }}>
      <div className="mx-auto max-w-6xl px-6 grid lg:grid-cols-[1fr_1.6fr] gap-12">
        <div className="lg:sticky lg:top-28 self-start">
          <SectionHead eyebrow={t('FAQ')} title={t('Questions schools ask')} />
        </div>
        <div>
          {FAQ.map((f, i) => {
            const on = open === i;
            return (
              <div key={f.q} style={{ borderBottom: `1px solid ${C.line}` }}>
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() => setOpen(on ? null : i)}
                  className="w-full py-5 flex items-center justify-between gap-6 text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c2550a] rounded"
                >
                  <span className="text-[17px] font-medium" style={{ ...ty.h3, color: C.text }}>{t(f.q)}</span>
                  <span className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center" style={{ border: `1px solid ${C.line}`, color: C.text2, background: '#fff' }}>
                    {on ? <Minus className="w-3.5 h-3.5" strokeWidth={2} /> : <Plus className="w-3.5 h-3.5" strokeWidth={2} />}
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <p className="pb-6 pr-12 text-[16px] max-w-[65ch]" style={{ ...ty.body, color: C.text2 }}>{t(f.a)}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── Closing call to action, with the three start steps inline ───────────────

export function ClosingCta() {
  const t = useT();
  const ty = useType();
  const steps = [
    { title: 'Book a demo', body: 'Tell us about your institution. We call you back and show the app.' },
    { title: 'We set you up', body: 'Your classes, sections, fees and staff go in. Madrasa mode turns on if you need it.' },
    { title: 'Go live', body: 'Teachers take attendance, the office collects fees, parents see it all.' },
  ];
  return (
    <section className="px-4 sm:px-6 py-24">
      <Reveal>
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] px-8 py-14 md:px-14 md:py-20" style={{ background: C.accentSoft, border: '1px solid #fde3cf' }}>
          <div aria-hidden className="absolute -right-40 -top-40 w-[520px] h-[520px] rounded-full pointer-events-none" style={{ background: 'radial-gradient(closest-side, rgba(245,119,34,0.18), rgba(245,119,34,0))' }} />
          <div className="relative grid lg:grid-cols-[1.2fr_1fr] gap-12 items-center">
            <div>
              <h2 className="text-[32px] md:text-[48px] max-w-[16ch]" style={{ ...ty.h2, color: C.text }}>
                {t('See it with your own classes')}
              </h2>
              <p className="mt-5 text-[17px] md:text-[19px] max-w-[46ch]" style={{ ...ty.lead, color: C.text2 }}>
                {t('We set up a demo with your class names and fee heads, and walk your office through it.')}
              </p>
              <div className="mt-9 flex flex-col sm:flex-row gap-3">
                <PrimaryButton to="/request-demo">
                  {t('Book a demo')} <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2} aria-hidden />
                </PrimaryButton>
                <SecondaryButton to="/login">{t('Sign in')}</SecondaryButton>
              </div>
            </div>
            <ol className="relative space-y-8">
              <span aria-hidden className="absolute left-4 top-4 bottom-4 w-px" style={{ background: '#fbd5b5' }} />
              <motion.span
                aria-hidden
                className="absolute left-4 top-4 bottom-4 w-px"
                style={{ background: C.button, transformOrigin: '50% 0%' }}
                initial={{ scaleY: 0 }}
                whileInView={{ scaleY: 1 }}
                viewport={{ once: true, margin: '-80px' }}
                transition={{ duration: 1.2, ease: EASE, delay: 0.2 }}
              />
              {steps.map((s, i) => (
                <motion.li
                  key={s.title}
                  className="relative flex gap-4"
                  initial={{ opacity: 0, x: 14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: '-80px' }}
                  transition={{ duration: 0.45, ease: EASE, delay: 0.25 + i * 0.35 }}
                >
                  <span className="relative w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-sm font-semibold bg-white" style={{ color: C.button, border: '1px solid #fbd5b5' }}>
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[16px]" style={{ ...ty.h3, color: C.text }}>{t(s.title)}</p>
                    <p className="mt-1 text-[15px]" style={{ ...ty.body, color: C.text2 }}>{t(s.body)}</p>
                  </div>
                </motion.li>
              ))}
            </ol>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
