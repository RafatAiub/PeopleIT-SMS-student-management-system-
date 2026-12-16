import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  BookOpenText,
  Briefcase,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Languages,
  MessageSquareText,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, PrimaryButton, Reveal, SERIF, SectionTitle, Tick } from './kit';

// ── Made for Bangladesh strip ───────────────────────────────────────────────

export function LocalStrip() {
  const t = useT();
  const items = [
    { icon: Languages, title: 'Bangla and English', body: 'Every screen, for every person' },
    { icon: Banknote, title: 'bKash and Nagad', body: 'Parents pay you directly with a TrxID' },
    { icon: MessageSquareText, title: 'SMS to any mobile', body: 'Through a Bangladeshi SMS gateway' },
    { icon: Smartphone, title: 'Works on any phone', body: 'Teachers mark attendance on mobile' },
  ];
  return (
    <section aria-label={t('Made for Bangladesh')} style={{ borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}`, background: C.card }}>
      <div className="mx-auto max-w-6xl px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-8">
        {items.map((x, i) => (
          <Reveal key={x.title} delay={i * 0.06}>
            <div className="flex gap-3">
              <x.icon className="w-5 h-5 mt-0.5 shrink-0" strokeWidth={1.5} style={{ color: C.button }} aria-hidden />
              <div>
                <p className="text-[15px] font-medium" style={{ color: C.text }}>{t(x.title)}</p>
                <p className="mt-1 text-sm" style={{ color: C.text2 }}>{t(x.body)}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ── A school day: the line draws as you scroll ──────────────────────────────

const DAY = [
  { time: '07:55', title: 'Gate opens, teachers mark attendance', body: 'On their phone, class by class. The register fills in for the office straight away.' },
  { time: '08:15', title: 'Guardians of absent students get an SMS', body: 'No phone calls. The message goes out in Bangla with the school name.' },
  { time: '11:30', title: 'A parent pays the December fee by bKash', body: 'They enter the TrxID. The accountant checks it and the receipt is ready to print.' },
  { time: '14:00', title: 'Hifz teachers record Sabaq, Sabqi and Manzil', body: 'Each student’s para progress updates for the principal and the parents.' },
  { time: '17:00', title: 'The principal sees the whole day on one screen', body: 'Attendance, money collected and students who may need help, ready before tomorrow.' },
];

export function SchoolDay() {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 70%', 'end 60%'] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });
  return (
    <section id="day" className="scroll-mt-20 py-24 md:py-32" style={{ background: C.card, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
      <div className="mx-auto max-w-6xl px-6 grid lg:grid-cols-[1fr_1.2fr] gap-12">
        <div className="lg:sticky lg:top-28 self-start">
          <SectionTitle eyebrow={t('A day with PeopleNIT')} title={t('From the first bell to the last report')} body={t('Here is what a normal Thursday looks like once your institution is on PeopleNIT SMS.')} />
        </div>
        <div ref={ref} className="relative pl-10">
          <div className="absolute left-[11px] top-2 bottom-2 w-px" style={{ background: C.line }} />
          <motion.div className="absolute left-[11px] top-2 bottom-2 w-px origin-top" style={{ background: C.accent, scaleY }} />
          <ol className="space-y-12">
            {DAY.map((d, i) => (
              <DayItem key={d.time} d={d} i={i} t={t} />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function DayItem({ d, i, t }: { d: (typeof DAY)[number]; i: number; t: ReturnType<typeof useT> }) {
  const ref = useRef<HTMLLIElement>(null);
  const inView = useInView(ref, { once: true, margin: '-35% 0px -35% 0px' });
  return (
    <li ref={ref} className="relative">
      <motion.span
        className="absolute -left-10 top-1 w-[23px] h-[23px] rounded-full flex items-center justify-center"
        animate={{ background: inView ? C.accent : C.card, borderColor: inView ? C.accent : 'rgba(31,27,22,0.18)' }}
        transition={{ duration: 0.3 }}
        style={{ border: '1px solid' }}
      >
        {inView && <Tick draw className="w-3.5 h-3.5" color={C.ink} />}
      </motion.span>
      <Reveal delay={0.02 * i}>
        <p className="text-xs font-mono tabular-nums" style={{ color: C.muted }}>{d.time}</p>
        <h3 className="mt-1 text-xl font-medium" style={{ color: C.text }}>{t(d.title)}</h3>
        <p className="mt-2 text-[15px] leading-[1.65] max-w-lg" style={{ color: C.text2 }}>{t(d.body)}</p>
      </Reveal>
    </li>
  );
}

// ── Parent portal on a phone ────────────────────────────────────────────────

function Ring({ value }: { value: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true });
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <svg ref={ref} viewBox="0 0 72 72" className="w-[72px] h-[72px] -rotate-90" aria-hidden>
      <circle cx="36" cy="36" r={r} fill="none" stroke={C.raised} strokeWidth="6" />
      <motion.circle
        cx="36"
        cy="36"
        r={r}
        fill="none"
        stroke={C.ok}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={inView ? { strokeDashoffset: c * (1 - value / 100) } : undefined}
        transition={{ duration: 1.4, ease: EASE, delay: 0.3 }}
      />
    </svg>
  );
}

export function ParentPortal() {
  const t = useT();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [40, -40]);
  return (
    <section id="parents" className="scroll-mt-20 py-24 md:py-32 overflow-hidden">
      <div ref={ref} className="mx-auto max-w-6xl px-6 grid md:grid-cols-2 gap-16 items-center">
        <div>
          <SectionTitle
            eyebrow={t('For parents')}
            title={t('Parents see everything with their child’s login')}
            body={t('No extra accounts. Parents sign in with the student ID and password and see attendance, dues, results and Hifz progress, in Bangla or English.')}
          />
          <Reveal delay={0.1}>
            <ul className="mt-8 space-y-3 text-[15px]">
              {['Attendance for the month', 'Dues with bKash or Nagad TrxID payment', 'Result cards after each exam', 'Hifz progress for madrasa students'].map((x) => (
                <li key={x} className="flex items-center gap-3" style={{ color: C.text }}>
                  <Tick /> {t(x)}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <motion.div style={{ y }} className="flex justify-center">
          <div className="relative w-[300px] rounded-[44px] p-3" style={{ background: C.ink, boxShadow: '0 40px 80px -30px rgba(31,27,22,0.45)' }}>
            <div className="absolute top-5 left-1/2 -translate-x-1/2 w-20 h-5 rounded-full z-10" style={{ background: '#0b0a08' }} />
            <div className="rounded-[34px] overflow-hidden" style={{ background: C.page }}>
              <div className="px-5 pt-12 pb-4" style={{ background: C.card, borderBottom: `1px solid ${C.line}` }}>
                <p className="text-xs" style={{ color: C.muted }}>{t('Parent portal')}</p>
                <p className="mt-1 text-[17px] font-medium" style={{ color: C.text }}>Yusuf Hasan</p>
                <p className="text-xs" style={{ color: C.text2 }}>{t('Class 6 · Section A · Roll 1')}</p>
              </div>
              <div className="p-4 space-y-3">
                <div className="rounded-2xl p-4 flex items-center gap-4" style={{ background: C.card, border: `1px solid ${C.line}` }}>
                  <div className="relative">
                    <Ring value={96} />
                    <span className="absolute inset-0 flex items-center justify-center text-sm font-medium tabular-nums" style={{ color: C.text }}>96%</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium" style={{ color: C.text }}>{t('Attendance')}</p>
                    <p className="text-xs" style={{ color: C.text2 }}>{t('22 of 23 days this month')}</p>
                  </div>
                </div>
                <div className="rounded-2xl p-4" style={{ background: C.card, border: `1px solid ${C.line}` }}>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium" style={{ color: C.text }}>{t('Due')}</p>
                    <p className="text-[22px] leading-none font-medium tabular-nums" style={{ color: C.text }}>৳500</p>
                  </div>
                  <div className="mt-3 h-10 rounded-xl flex items-center justify-center text-sm font-medium" style={{ background: C.button, color: '#fff' }}>
                    {t('Pay by bKash or Nagad')}
                  </div>
                </div>
                <div className="rounded-2xl p-4" style={{ background: C.card, border: `1px solid ${C.line}` }}>
                  <div className="flex items-center justify-between text-sm">
                    <p className="font-medium" style={{ color: C.text }}>{t('Hifz')}</p>
                    <p className="text-xs font-mono" style={{ color: C.muted }}>{t('{n} of 30 paras', { n: 11 })}</p>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full overflow-hidden" style={{ background: C.raised }}>
                    <motion.div className="h-full origin-left rounded-full" style={{ background: C.accent }} initial={{ scaleX: 0 }} whileInView={{ scaleX: 11 / 30 }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE, delay: 0.5 }} />
                  </div>
                  <p className="mt-2 text-xs" style={{ color: C.text2 }}>{t('Today: Sabaq An-Naba 1–16')}</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

// ── Madrasa mode: flip the switch, the menu grows ───────────────────────────

export function MadrasaMode() {
  const t = useT();
  const [on, setOn] = useState(true);
  const extra = [
    { icon: BookOpenText, label: 'Hifz' },
    { icon: HeartHandshake, label: 'Character' },
    { icon: HandCoins, label: 'Donations' },
  ];
  const base = ['Students', 'Attendance', 'Fees', 'Exams'];
  return (
    <section id="madrasa" className="scroll-mt-20 py-24 md:py-32" style={{ background: C.raised }}>
      <div className="mx-auto max-w-6xl px-6 grid md:grid-cols-[1.1fr_1fr] gap-16 items-center">
        <div>
          <SectionTitle
            eyebrow={t('Madrasa mode')}
            title={t('One switch turns it into a madrasa system')}
            body={t('Hifz tracking, character records and donations appear next to the general subjects. Turn it off and they are gone. Try it.')}
          />
        </div>
        <Reveal>
          <div className="rounded-2xl p-5" style={{ background: C.card, border: `1px solid ${C.line}`, boxShadow: '0 24px 48px -24px rgba(31,27,22,0.2)' }}>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => setOn((v) => !v)}
              className="w-full flex items-center justify-between rounded-xl px-4 h-14 cursor-pointer focus-visible:outline focus-visible:outline-2"
              style={{ background: C.raised, outlineColor: C.button }}
            >
              <span className="text-[15px] font-medium" style={{ color: C.text }}>{t('Madrasa mode')}</span>
              <span className="relative w-12 h-7 rounded-full transition-colors duration-200" style={{ background: on ? C.button : '#cfc6b8' }}>
                <motion.span className="absolute top-1 w-5 h-5 rounded-full bg-white shadow" animate={{ left: on ? 24 : 4 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }} />
              </span>
            </button>
            <ul className="mt-4">
              {base.map((b) => (
                <li key={b} className="h-10 px-4 flex items-center text-sm" style={{ color: C.text2 }}>{t(b)}</li>
              ))}
              <AnimatePresence initial={false}>
                {on &&
                  extra.map((x, i) => (
                    <motion.li
                      key={x.label}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 40, transition: { duration: 0.3, ease: EASE, delay: i * 0.05 } }}
                      exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}
                      className="px-4 flex items-center gap-2.5 text-sm overflow-hidden rounded-lg"
                      style={{ color: C.accentInk, background: 'rgba(245,119,34,0.08)' }}
                    >
                      <x.icon className="w-4 h-4" strokeWidth={1.5} aria-hidden /> {t(x.label)}
                    </motion.li>
                  ))}
              </AnimatePresence>
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── Who uses it ─────────────────────────────────────────────────────────────

export function Roles() {
  const t = useT();
  const roles = [
    { icon: Briefcase, who: 'Principal', what: 'Sees today’s attendance, money collected and students who may need help, on one screen.' },
    { icon: Banknote, who: 'Office and accounts', what: 'Issues invoices, checks TrxIDs, prints receipts and follows up dues.' },
    { icon: GraduationCap, who: 'Teachers', what: 'Mark attendance, enter marks and record Hifz lessons from their phone.' },
    { icon: Users, who: 'Parents', what: 'Follow attendance, dues, results and Hifz with their child’s login.' },
  ];
  return (
    <section className="py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <SectionTitle eyebrow={t('Who it is for')} title={t('Everyone at school gets their own view')} />
        <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {roles.map((r, i) => (
            <Reveal key={r.who} delay={i * 0.06}>
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.18 }}
                className="h-full rounded-2xl p-6 transition-shadow duration-200 hover:shadow-[0_16px_32px_-16px_rgba(31,27,22,0.25)]"
                style={{ background: C.card, border: `1px solid ${C.line}` }}
              >
                <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: C.raised }}>
                  <r.icon className="w-5 h-5" strokeWidth={1.5} style={{ color: C.button }} aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-medium" style={{ color: C.text }}>{t(r.who)}</h3>
                <p className="mt-2 text-sm leading-[1.65]" style={{ color: C.text2 }}>{t(r.what)}</p>
              </motion.div>
            </Reveal>
          ))}
        </div>
        <Reveal delay={0.2}>
          <div className="mt-6 rounded-2xl p-6 flex flex-col md:flex-row gap-4 md:items-center" style={{ background: C.card, border: `1px solid ${C.line}` }}>
            <ShieldCheck className="w-6 h-6 shrink-0" strokeWidth={1.5} style={{ color: C.ok }} aria-hidden />
            <p className="text-[15px] leading-[1.6]" style={{ color: C.text2 }}>
              <span className="font-medium" style={{ color: C.text }}>{t('Each institution’s data is kept separate.')}</span>{' '}
              {t('Staff only see what their role allows, and you decide who can do what.')}
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── How you start ───────────────────────────────────────────────────────────

export function HowItWorks() {
  const t = useT();
  const steps = [
    { icon: UserRound, title: 'Book a demo', body: 'Tell us about your institution. We call you back and show the app.' },
    { icon: Sparkles, title: 'We set you up', body: 'Your classes, sections, fees and staff go in. Madrasa mode turns on if you need it.' },
    { icon: BadgeCheck, title: 'Go live', body: 'Teachers take attendance, the office collects fees, parents see it all.' },
  ];
  return (
    <section id="how" className="scroll-mt-20 py-24 md:py-32" style={{ background: C.card, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
      <div className="mx-auto max-w-6xl px-6">
        <SectionTitle eyebrow={t('How you start')} title={t('Up and running without the paperwork')} center />
        <div className="mt-16 relative grid md:grid-cols-3 gap-10">
          <motion.div
            aria-hidden
            className="hidden md:block absolute top-6 left-[16%] right-[16%] h-px origin-left"
            style={{ background: C.accent }}
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true, margin: '-120px' }}
            transition={{ duration: 1.2, ease: EASE }}
          />
          {steps.map((s, i) => (
            <Reveal key={s.title} delay={0.2 + i * 0.25} className="relative text-center">
              <span className="relative z-10 mx-auto w-12 h-12 rounded-full flex items-center justify-center" style={{ background: C.page, border: `1px solid ${C.accent}` }}>
                <s.icon className="w-5 h-5" strokeWidth={1.5} style={{ color: C.button }} aria-hidden />
              </span>
              <p className="mt-5 text-xs font-mono" style={{ color: C.muted }}>0{i + 1}</p>
              <h3 className="mt-1 text-xl font-medium" style={{ color: C.text }}>{t(s.title)}</h3>
              <p className="mt-2 text-[15px] leading-[1.65] max-w-xs mx-auto" style={{ color: C.text2 }}>{t(s.body)}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── FAQ ─────────────────────────────────────────────────────────────────────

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
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-3xl px-6">
        <SectionTitle eyebrow={t('FAQ')} title={t('Questions schools ask')} center />
        <div className="mt-12">
          {FAQ.map((f, i) => {
            const on = open === i;
            return (
              <Reveal key={f.q} delay={i * 0.04}>
                <div style={{ borderBottom: `1px solid ${C.line}` }}>
                  <button
                    type="button"
                    aria-expanded={on}
                    onClick={() => setOpen(on ? null : i)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline focus-visible:outline-2 rounded"
                    style={{ outlineColor: C.button }}
                  >
                    <span className="text-[17px] font-medium" style={{ color: C.text }}>{t(f.q)}</span>
                    <span className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center transition-colors duration-200" style={{ background: on ? C.text : C.raised, color: on ? C.page : C.text2 }}>
                      {on ? <Minus className="w-4 h-4" strokeWidth={1.75} /> : <Plus className="w-4 h-4" strokeWidth={1.75} />}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {on && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <p className="pb-6 pr-12 text-[15px] leading-[1.7]" style={{ color: C.text2 }}>{t(f.a)}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── Closing band ────────────────────────────────────────────────────────────

export function ClosingCta() {
  const t = useT();
  return (
    <section className="px-4 sm:px-6 pb-24">
      <Reveal>
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] px-8 py-16 md:px-16 md:py-24" style={{ background: C.ink }}>
          {/* The register paper again, in ink */}
          <div
            aria-hidden
            className="absolute inset-0 pointer-events-none opacity-60"
            style={{ backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent 35px, rgba(247,244,238,0.05) 35px, rgba(247,244,238,0.05) 36px)' }}
          />
          <div className="relative grid md:grid-cols-[1.4fr_1fr] gap-10 items-end">
            <div>
              <h2 className="text-[44px] md:text-[64px] leading-[1]" style={{ fontFamily: SERIF, color: '#f7f4ee', letterSpacing: '-0.01em' }}>
                {t('See it with your own classes')}
              </h2>
              <p className="mt-5 text-lg leading-[1.6] max-w-lg" style={{ color: '#cfc6b8' }}>
                {t('We set up a demo with your class names and fee heads, and walk your office through it.')}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:justify-end">
              <PrimaryButton to="/request-demo" tone="bright">
                {t('Book a demo')} <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
              </PrimaryButton>
              <Link to="/login" className="h-12 inline-flex items-center px-5 rounded-[10px] text-[15px] transition-colors duration-150 hover:bg-white/10" style={{ color: '#f7f4ee', border: '1px solid rgba(247,244,238,0.2)' }}>
                {t('Sign in')}
              </Link>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
