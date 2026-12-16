import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenText,
  CalendarCheck2,
  ClipboardList,
  Globe,
  GraduationCap,
  HeartHandshake,
  Languages,
  Menu,
  MessageSquareText,
  ReceiptText,
  UserRoundSearch,
  Users,
  X,
} from 'lucide-react';
import { LogoMark } from '../../components/common/LogoMark';
import { LegalFooterLinks } from '../legal/LegalLinks';
import { useLocaleStore, useT } from '@/i18n';

/**
 * Public front page (logged-out visitors at "/").
 *
 * Direction (unslop): a Bangladeshi school office — the attendance register
 * and the fee receipt book. Warm paper neutrals, one brand-orange accent,
 * the hero "moment" is a preview of the real register + a paid receipt.
 * Signature: the register tick, used only where something is done.
 * Facts only: every feature named here exists in the app.
 */

// Warm light ramp + brand accent (orange #f57722 never carries white text;
// buttons use #c2550a).
const C = {
  page: '#f7f4ee',
  card: '#fdfbf7',
  raised: '#efe9df',
  text: '#1f1b16',
  text2: '#5e554a',
  muted: '#7b7266',
  line: 'rgba(31,27,22,0.09)',
  accent: '#f57722',
  button: '#c2550a',
  buttonHover: '#a8480a',
  ok: '#16a34a',
  bad: '#dc2626',
};

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

const Tick: React.FC<{ className?: string; color?: string }> = ({ className = 'w-4 h-4', color = C.ok }) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden fill="none">
    <path d="M3.5 8.5l3 3 6-7" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const PrimaryButton: React.FC<{ to: string; children: React.ReactNode; size?: 'md' | 'lg' }> = ({ to, children, size = 'lg' }) => (
  <Link
    to={to}
    className={`inline-flex items-center gap-2 rounded-[10px] font-medium text-white transition-colors active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
      size === 'lg' ? 'h-12 px-5 text-[15px]' : 'h-9 px-4 text-sm'
    }`}
    style={{ background: C.button, transitionTimingFunction: EASE }}
    onMouseEnter={(e) => (e.currentTarget.style.background = C.buttonHover)}
    onMouseLeave={(e) => (e.currentTarget.style.background = C.button)}
  >
    {children}
  </Link>
);

function LangSwitch() {
  const { lang, setLang } = useLocaleStore();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
      className="inline-flex items-center gap-2 h-9 px-3 rounded-lg text-sm transition-colors hover:bg-[#efe9df]"
      style={{ color: C.text2 }}
      aria-label={lang === 'en' ? 'বাংলায় দেখুন' : 'View in English'}
    >
      <Languages className="w-4 h-4" strokeWidth={1.5} aria-hidden />
      {lang === 'en' ? 'বাংলা' : 'English'}
    </button>
  );
}

// ── Hero preview: the register and a paid receipt ───────────────────────────

const REGISTER: Array<{ roll: number; name: string; status: 'P' | 'A' | 'L' }> = [
  { roll: 1, name: 'Ayesha Rahman', status: 'P' },
  { roll: 2, name: 'Tanvir Hossain', status: 'P' },
  { roll: 3, name: 'Nusrat Jahan', status: 'A' },
  { roll: 4, name: 'Arif Chowdhury', status: 'P' },
  { roll: 5, name: 'Sumaiya Akter', status: 'L' },
  { roll: 6, name: 'Rafi Islam', status: 'P' },
];

function ProductPreview() {
  const t = useT();
  const statusLabel = { P: t('Present'), A: t('Absent'), L: t('Late') };
  return (
    <div className="relative">
      {/* Register */}
      <div className="rounded-2xl overflow-hidden" style={{ background: C.card, border: `1px solid ${C.line}`, boxShadow: '0 8px 24px rgba(0,0,0,0.06)' }}>
        <div className="flex items-center justify-between px-5 h-14" style={{ borderBottom: `1px solid ${C.line}` }}>
          <div>
            <p className="text-sm font-medium" style={{ color: C.text }}>{t('Class 6 · Section A')}</p>
            <p className="text-xs font-mono tabular-nums" style={{ color: C.muted }}>{t('Thursday, 17 December')}</p>
          </div>
          <p className="text-xs font-mono tabular-nums" style={{ color: C.text2 }}>
            {t('{p} of {n} present', { p: 32, n: 34 })}
          </p>
        </div>
        <ul>
          {REGISTER.map((r, i) => (
            <li
              key={r.roll}
              className="flex items-center gap-3 px-5 h-11 text-sm"
              style={{ borderTop: i ? `1px solid ${C.line}` : undefined }}
            >
              <span className="w-6 text-xs font-mono tabular-nums" style={{ color: C.muted }}>{String(r.roll).padStart(2, '0')}</span>
              <span className="flex-1 truncate" style={{ color: C.text }}>{r.name}</span>
              <span className="inline-flex items-center gap-2 text-xs" style={{ color: r.status === 'A' ? C.bad : C.text2 }}>
                {r.status === 'P' ? <Tick /> : <span className="w-4 text-center font-mono">{r.status}</span>}
                <span className="hidden sm:inline">{statusLabel[r.status]}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="px-5 h-11 flex items-center text-xs" style={{ borderTop: `1px solid ${C.line}`, color: C.muted, background: C.raised }}>
          {t('Guardians of absent students get an SMS')}
        </div>
      </div>

      {/* Receipt — the moment */}
      <div
        className="hidden md:block absolute -right-8 -bottom-36 w-64 rounded-xl p-4"
        style={{ background: '#fffdf8', border: `1px solid ${C.line}`, boxShadow: '0 12px 32px rgba(31,27,22,0.12)', transform: 'rotate(2deg)' }}
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium" style={{ color: C.text2 }}>{t('Fee receipt')}</p>
          <p className="text-[11px] font-mono" style={{ color: C.muted }}>INV-2026-000142</p>
        </div>
        <p className="mt-3 text-sm" style={{ color: C.text }}>Ayesha Rahman · {t('December tuition')}</p>
        <p className="mt-1 text-[28px] leading-none font-medium tabular-nums" style={{ color: C.text }}>৳1,500</p>
        <div className="mt-3 pt-3 flex items-center justify-between text-xs" style={{ borderTop: `1px dashed ${C.line}` }}>
          <span className="font-mono" style={{ color: C.muted }}>bKash · TrxID 9KD71XQ2PA</span>
          <span className="inline-flex items-center gap-1 font-medium" style={{ color: C.ok }}>
            <Tick className="w-3.5 h-3.5" /> {t('Paid')}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Sections ────────────────────────────────────────────────────────────────

const FEATURES: Array<{ icon: React.ElementType; title: string; body: string }> = [
  { icon: CalendarCheck2, title: 'Attendance register', body: 'Mark a class in a minute, by day or by week. Holidays and weekends lock themselves.' },
  { icon: ReceiptText, title: 'Fees and receipts', body: 'Invoices, part payments and printed receipts. Parents send a bKash or Nagad TrxID and your staff confirm it.' },
  { icon: ClipboardList, title: 'Exams and results', body: 'Enter marks by subject and print result cards for every student.' },
  { icon: MessageSquareText, title: 'SMS to parents', body: 'Absence alerts, fee reminders and notices in Bangla or English.' },
  { icon: Users, title: 'Parent portal', body: "Parents sign in with their child's ID to see attendance, dues and results." },
  { icon: UserRoundSearch, title: 'Admissions', body: 'An online admission form and enquiry list, from first call to enrolled student.' },
  { icon: GraduationCap, title: 'Teachers and staff', body: 'Timetable, staff attendance, leave and payroll in the same place.' },
  { icon: Globe, title: 'School website', body: 'A public website for your institution, edited from the dashboard.' },
];

const STEPS: Array<{ title: string; body: string }> = [
  { title: 'Book a demo', body: 'Tell us about your institution. We call you back and show the app.' },
  { title: 'We set you up', body: 'Your classes, sections, fees and staff go in. Madrasa mode turns on if you need it.' },
  { title: 'Go live', body: 'Teachers take attendance, the office collects fees, parents see it all.' },
];

const FAQ: Array<{ q: string; a: string }> = [
  { q: 'Does it work in Bangla?', a: 'Yes. Every screen can switch between Bangla and English, and each person chooses their own.' },
  { q: 'Can parents pay with bKash or Nagad?', a: 'Yes. Parents pay to your own bKash or Nagad number and enter the TrxID. Your staff check it and the receipt is issued.' },
  { q: 'Do parents need a separate account?', a: "No. Parents sign in with their child's student ID and password." },
  { q: 'Is it suitable for a madrasa?', a: 'Yes. Madrasa mode adds Hifz tracking (Sabaq, Sabqi, Manzil and para progress), character records and donations.' },
  { q: 'Is our data kept separate from other schools?', a: "Yes. Each institution's data is kept separate, and staff only see what their role allows." },
];

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#madrasa', label: 'Madrasa' },
  { href: '#how', label: 'How it works' },
  { href: '#faq', label: 'FAQ' },
];

export default function Landing() {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh" style={{ background: C.page, color: C.text }}>
      {/* Navigation */}
      <header className="sticky top-0 z-30" style={{ background: 'rgba(247,244,238,0.92)', backdropFilter: 'blur(8px)', borderBottom: `1px solid ${C.line}` }}>
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="PeopleNIT SMS">
            <LogoMark className="w-8 h-8" />
            <span className="text-[17px] font-semibold" style={{ color: C.text }}>PeopleNIT SMS</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1 text-sm" aria-label={t('Main')}>
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="h-9 px-3 inline-flex items-center rounded-lg transition-colors hover:bg-[#efe9df]" style={{ color: C.text2 }}>
                {t(n.label)}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <LangSwitch />
            <Link to="/login" className="hidden sm:inline-flex h-9 px-3 items-center rounded-lg text-sm transition-colors hover:bg-[#efe9df]" style={{ color: C.text }}>
              {t('Sign in')}
            </Link>
            <span className="hidden sm:inline-flex ml-2">
              <PrimaryButton to="/request-demo" size="md">{t('Book a demo')}</PrimaryButton>
            </span>
            <button
              type="button"
              className="md:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg"
              style={{ color: C.text }}
              aria-label={menuOpen ? t('Close menu') : t('Open menu')}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="md:hidden px-6 pb-4 flex flex-col gap-1" style={{ borderTop: `1px solid ${C.line}` }}>
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} className="h-10 flex items-center text-[15px]" style={{ color: C.text2 }}>
                {t(n.label)}
              </a>
            ))}
            <Link to="/login" className="h-10 flex items-center text-[15px]" style={{ color: C.text }}>{t('Sign in')}</Link>
            <div className="pt-2"><PrimaryButton to="/request-demo" size="md">{t('Book a demo')}</PrimaryButton></div>
          </div>
        )}
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-6 pt-16 pb-24 md:pt-24 md:pb-40 grid md:grid-cols-2 gap-12 md:gap-16 items-center">
          <div>
            <h1 className="text-[40px] md:text-[56px] leading-[1.06] font-medium" style={{ letterSpacing: '-0.025em' }}>
              {t('Run your school or madrasa from one register')}
            </h1>
            <p className="mt-6 text-lg leading-[1.6] max-w-xl" style={{ color: C.text2 }}>
              {t('Attendance, fees, exams, Hifz and parent SMS for institutions in Bangladesh, in Bangla and English.')}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <PrimaryButton to="/request-demo">
                {t('Book a demo')}
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden />
              </PrimaryButton>
              <Link to="/login" className="h-12 inline-flex items-center px-2 text-[15px] underline-offset-4 hover:underline" style={{ color: C.text }}>
                {t('Sign in to your institution')}
              </Link>
            </div>
          </div>
          <ProductPreview />
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20" style={{ background: C.card, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
          <div className="mx-auto max-w-6xl px-6 py-24">
            <h2 className="text-[32px] leading-[1.15] font-medium max-w-2xl" style={{ letterSpacing: '-0.02em' }}>
              {t('Everything the office, teachers and parents use every day')}
            </h2>
            <div className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
              {FEATURES.map((f) => (
                <div key={f.title}>
                  <f.icon className="w-[18px] h-[18px]" strokeWidth={1.5} style={{ color: C.muted }} aria-hidden />
                  <h3 className="mt-3 text-[15px] font-medium">{t(f.title)}</h3>
                  <p className="mt-2 text-sm leading-[1.6]" style={{ color: C.text2 }}>{t(f.body)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Madrasa */}
        <section id="madrasa" className="scroll-mt-20 mx-auto max-w-6xl px-6 py-24 grid md:grid-cols-[1fr_1.1fr] gap-12 items-center">
          <div>
            <h2 className="text-[32px] leading-[1.15] font-medium" style={{ letterSpacing: '-0.02em' }}>{t('Built for madrasas too')}</h2>
            <p className="mt-4 text-base leading-[1.7]" style={{ color: C.text2 }}>
              {t('Turn on Madrasa mode and the same app tracks Hifz, character and donations, next to the general subjects.')}
            </p>
            <ul className="mt-6 space-y-3 text-[15px]">
              {[
                { icon: BookOpenText, label: 'Daily Sabaq, Sabqi and Manzil for each halaqa' },
                { icon: HeartHandshake, label: 'Character records and donation receipts' },
                { icon: Users, label: 'Parents see Hifz progress in their portal' },
              ].map((r) => (
                <li key={r.label} className="flex items-start gap-3">
                  <r.icon className="w-[18px] h-[18px] mt-0.5 shrink-0" strokeWidth={1.5} style={{ color: C.muted }} aria-hidden />
                  <span>{t(r.label)}</span>
                </li>
              ))}
            </ul>
          </div>
          {/* Para grid: 30 paras, memorised in ink, current one in the accent */}
          <div className="rounded-2xl p-6" style={{ background: C.card, border: `1px solid ${C.line}` }}>
            <div className="flex items-baseline justify-between">
              <p className="text-sm font-medium">Abdullah Karim · {t('Hifz progress')}</p>
              <p className="text-xs font-mono tabular-nums" style={{ color: C.muted }}>{t('{n} of 30 paras', { n: 11 })}</p>
            </div>
            <div className="mt-5 grid grid-cols-10 gap-2" role="img" aria-label={t('{n} of 30 paras', { n: 11 })}>
              {Array.from({ length: 30 }, (_, i) => {
                const para = 30 - i; // memorised from Para 30 backwards
                const done = para >= 20;
                const current = para === 19;
                return (
                  <div
                    key={para}
                    className="h-9 rounded-md flex items-center justify-center text-xs font-mono tabular-nums"
                    style={{
                      background: done ? C.text : current ? '#fde4d1' : C.raised,
                      color: done ? '#fdfbf7' : current ? '#7a3606' : C.muted,
                      border: current ? `1px solid ${C.accent}` : undefined,
                    }}
                  >
                    {para}
                  </div>
                );
              })}
            </div>
            <div className="mt-5 pt-4 flex items-center justify-between text-xs" style={{ borderTop: `1px solid ${C.line}`, color: C.text2 }}>
              <span>{t('Today: Sabaq An-Naba 1–16')}</span>
              <span className="inline-flex items-center gap-1" style={{ color: C.ok }}><Tick className="w-3.5 h-3.5" /> {t('Done')}</span>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20" style={{ background: C.card, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
          <div className="mx-auto max-w-6xl px-6 py-24">
            <h2 className="text-[32px] leading-[1.15] font-medium" style={{ letterSpacing: '-0.02em' }}>{t('How you start')}</h2>
            <ol className="mt-12 grid md:grid-cols-3 gap-8">
              {STEPS.map((s, i) => (
                <li key={s.title} className="pt-5" style={{ borderTop: `1px solid ${C.text}` }}>
                  <span className="text-xs font-mono tabular-nums" style={{ color: C.muted }}>0{i + 1}</span>
                  <h3 className="mt-2 text-lg font-medium">{t(s.title)}</h3>
                  <p className="mt-2 text-sm leading-[1.6]" style={{ color: C.text2 }}>{t(s.body)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 mx-auto max-w-3xl px-6 py-24">
          <h2 className="text-[32px] leading-[1.15] font-medium" style={{ letterSpacing: '-0.02em' }}>{t('Questions schools ask')}</h2>
          <div className="mt-8">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5" style={{ borderBottom: `1px solid ${C.line}` }}>
                <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-[16px] font-medium">
                  {t(f.q)}
                  <span className="text-lg leading-none transition-transform group-open:rotate-45" style={{ color: C.muted }} aria-hidden>+</span>
                </summary>
                <p className="mt-3 text-[15px] leading-[1.7]" style={{ color: C.text2 }}>{t(f.a)}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing call to action */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <div className="rounded-2xl px-8 py-12 md:px-12 flex flex-col md:flex-row md:items-center gap-6 justify-between" style={{ background: C.raised }}>
            <div>
              <h2 className="text-[28px] leading-[1.2] font-medium" style={{ letterSpacing: '-0.02em' }}>{t('See it with your own classes')}</h2>
              <p className="mt-2 text-[15px]" style={{ color: C.text2 }}>{t('We set up a demo with your class names and fee heads.')}</p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <PrimaryButton to="/request-demo">{t('Book a demo')}</PrimaryButton>
              <Link to="/login" className="text-[15px] underline-offset-4 hover:underline" style={{ color: C.text }}>{t('Sign in')}</Link>
            </div>
          </div>
        </section>
      </main>

      <footer style={{ borderTop: `1px solid ${C.line}` }}>
        <div className="mx-auto max-w-6xl px-6 py-8 flex flex-col sm:flex-row gap-4 sm:items-center justify-between text-sm" style={{ color: C.muted }}>
          <div className="flex items-center gap-2">
            <LogoMark className="w-5 h-5" />
            <span>© {new Date().getFullYear()} PeopleNIT SMS</span>
          </div>
          <LegalFooterLinks />
        </div>
      </footer>
    </div>
  );
}
