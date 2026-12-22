import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpenText, HandCoins, HeartHandshake, Plus, Smartphone } from 'lucide-react';
import { useT } from '@/i18n';
import { PLAY_STORE_URL } from '@/lib/appLinks';
import { C, EASE, Eyebrow, Phone, PrimaryButton, Reveal, SecondaryButton, SectionHead, Shot, useType } from './kit';

// ── Parents and Madrasa, side by side ───────────────────────────────────────

export function ParentsAndMadrasa() {
  const t = useT();
  const ty = useType();
  const [on, setOn] = useState(true);
  const extra = [
    { icon: BookOpenText, label: 'Hifz' },
    { icon: HeartHandshake, label: 'Character' },
    { icon: HandCoins, label: 'Donations' },
  ];
  const base = ['Students', 'Attendance', 'Fees', 'Exams'];

  return (
    <section id="madrasa" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-6 grid lg:grid-cols-2 gap-3">
        {/* Parents */}
        <Reveal className="h-full">
          <article className="h-full rounded-[32px] overflow-hidden flex flex-col" style={{ background: C.alt }}>
            <div className="p-8 md:p-10 pb-0">
              <Eyebrow label="For parents" />
              <h3 className="mt-4 text-[26px] md:text-[32px] max-w-[18ch]" style={{ ...ty.h2, color: C.text }}>
                {t('Parents follow everything on their phone')}
              </h3>
              <p className="mt-4 text-[16px] max-w-[46ch]" style={{ ...ty.body, color: C.text2 }}>
                {t('No extra accounts. Parents sign in with the student ID and password and see attendance, dues, results and Hifz progress, in Bangla or English.')}
              </p>
            </div>
            <div className="relative mt-10 h-[320px] sm:h-[380px] md:h-[420px] overflow-hidden">
              <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.5, ease: EASE }} className="absolute left-1/2 top-0 -translate-x-[80%] md:-translate-x-[95%]">
                <Phone name="phone-portal" alt={t('The parent and student home on a phone: attendance, fees due, assignments and character badges')} className="w-[160px] sm:w-[200px] md:w-[240px]" />
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.5, ease: EASE, delay: 0.1 }} className="absolute left-1/2 top-12 -translate-x-[8%] md:-translate-x-[2%]">
                <Phone name="phone-fees" alt={t('My fees on a phone, with paid invoices and payment history')} className="w-[160px] sm:w-[200px] md:w-[240px]" />
              </motion.div>
            </div>
          </article>
        </Reveal>

        {/* Madrasa mode */}
        <Reveal delay={0.06} className="h-full">
          <article className="h-full rounded-[32px] overflow-hidden flex flex-col" style={{ background: C.alt }}>
            <div className="p-8 md:p-10">
              <Eyebrow label="Madrasa mode" />
              <h3 className="mt-4 text-[26px] md:text-[32px] max-w-[18ch]" style={{ ...ty.h2, color: C.text }}>
                {t('One switch turns it into a madrasa system')}
              </h3>
              <p className="mt-4 text-[16px] max-w-[46ch]" style={{ ...ty.body, color: C.text2 }}>
                {t('Hifz tracking, character records and donations appear next to the general subjects. Turn it off and they are gone. Try it.')}
              </p>

              <div className="mt-8 rounded-[24px] p-2 bg-white">
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => setOn((v) => !v)}
                  className="w-full flex items-center justify-between rounded-[18px] px-4 h-14 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0a0a0a]"
                  style={{ background: C.alt }}
                >
                  <span className="text-[15px] font-medium" style={{ color: C.text }}>{t('Madrasa mode')}</span>
                  <span className="relative w-11 h-6 rounded-full transition-colors duration-200" style={{ background: on ? C.text : '#d4d4d4' }}>
                    <motion.span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow" animate={{ x: on ? 20 : 0 }} transition={{ duration: 0.2, ease: EASE }} />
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
                          style={{ color: C.text, background: C.alt }}
                        >
                          <x.icon className="w-4 h-4" strokeWidth={1.75} aria-hidden /> {t(x.label)}
                        </motion.li>
                      ))}
                  </AnimatePresence>
                </ul>
              </div>
            </div>
            <div className="relative mt-auto h-[200px] overflow-hidden">
              <div className="absolute left-8 md:left-10 top-0 w-[620px] max-w-none rounded-tl-xl overflow-hidden" style={{ border: `1px solid ${C.line}`, borderRight: 'none', borderBottom: 'none', boxShadow: '0 12px 32px -12px rgba(10,10,10,0.18)' }}>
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
  { q: 'Is there a phone app with alerts?', a: 'Yes. Install PeopleNIT on an Android phone and parents, teachers and staff get free alerts for absence, fees, results and notices, with no SMS cost. It works on iPhone and computers too.' },
  { q: 'Is our data kept separate from other schools?', a: "Yes. Each institution's data is kept separate, and staff only see what their role allows." },
];

export function Faq() {
  const t = useT();
  const ty = useType();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-6 grid lg:grid-cols-[1fr_1.6fr] gap-12">
        <div className="lg:sticky lg:top-28 self-start">
          <SectionHead eyebrow="FAQ" title={t('Questions schools ask')} />
        </div>
        <div>
          {FAQ.map((f, i) => {
            const on = open === i;
            return (
              <div key={f.q} style={{ borderTop: i ? `1px solid ${C.line}` : undefined }}>
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() => setOpen(on ? null : i)}
                  className="group w-full py-6 flex items-center justify-between gap-6 text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a0a0a] rounded"
                >
                  <span className="text-[18px] md:text-[20px]" style={{ ...ty.h3, color: C.text }}>{t(f.q)}</span>
                  <span
                    className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center transition-colors duration-200"
                    style={{ background: on ? C.brand : C.alt, color: on ? '#fff' : C.text }}
                  >
                    <Plus className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" strokeWidth={2} style={{ transform: on ? 'rotate(45deg)' : 'none' }} aria-hidden />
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

// ── Closing call to action: a black panel with the red pill ────────────────

export function ClosingCta() {
  const t = useT();
  const ty = useType();
  return (
    <section className="px-4 sm:px-6 pb-24">
      <Reveal>
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[32px] px-8 py-16 md:px-16 md:py-24 text-center flex flex-col items-center" style={{ background: C.dark }}>
          <h2 className="text-[36px] md:text-[64px] max-w-[16ch]" style={{ ...ty.h1, color: C.darkText }}>
            {t('See it with your own classes')}
          </h2>
          <p className="mt-6 text-[17px] md:text-[19px] max-w-[46ch]" style={{ ...ty.lead, color: C.darkText2 }}>
            {t('We set up a demo with your class names and fee heads, and walk your office through it.')}
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <PrimaryButton to="/request-demo" tone="brand" withArrow>{t('Book a demo')}</PrimaryButton>
            <SecondaryButton to="/login" dark>{t('Sign in')}</SecondaryButton>
          </div>
          {PLAY_STORE_URL && (
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-2 text-[15px] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded"
              style={{ color: C.darkText2 }}
            >
              <Smartphone className="w-4 h-4" aria-hidden />
              {t('Get the Android app on Google Play')}
            </a>
          )}
        </div>
      </Reveal>
    </section>
  );
}
