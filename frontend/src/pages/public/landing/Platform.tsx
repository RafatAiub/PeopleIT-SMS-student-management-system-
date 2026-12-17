import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
import {
  Activity,
  AlarmClock,
  ArrowRight,
  Award,
  Banknote,
  Bell,
  BookCopy,
  BookOpenText,
  Building2,
  Bus,
  CalendarDays,
  CalendarRange,
  Check,
  ClipboardCheck,
  ClipboardList,
  Code2,
  Contact,
  Contact2,
  CreditCard,
  Database,
  Eraser,
  FileText,
  Filter,
  Gauge,
  Globe,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  KeyRound,
  Landmark,
  LayoutTemplate,
  Library,
  LineChart,
  ListChecks,
  Mail,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Newspaper,
  Package,
  PenLine,
  Printer,
  QrCode,
  Receipt,
  ScanLine,
  School,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useT } from '@/i18n';
import { C, Counter, EASE, Eyebrow, Reveal, SectionHead, Shot, ZoomShot, useCalm, useIsDesktop, useType } from './kit';

// ════════════════════════════════════════════════════════════════════════════
// C. AI: the one dark section
// ════════════════════════════════════════════════════════════════════════════

/** What each AI task does, in the words of what it actually shows. */
const AI_CARDS: Array<{ icon: React.ElementType; title: string; body: string }> = [
  { icon: ShieldAlert, title: 'Academic risk', body: 'A score from attendance, marks, missed work and late arrivals, with the reasons shown.' },
  { icon: CalendarRange, title: 'Attendance patterns', body: 'Finds students who are often absent or late.' },
  { icon: Wallet, title: 'Fee risk', body: 'Shows families who are falling behind on fees.' },
  { icon: Gauge, title: 'Teacher workload', body: 'Shows how classes and periods are spread across teachers.' },
  { icon: Send, title: 'Message drafts', body: 'Drafts notices and messages for staff to edit and send.' },
  { icon: PenLine, title: 'Report-card comments', body: 'Suggests a comment for each student from their results.' },
  { icon: Globe, title: 'AI website generation', body: 'Builds a first draft of your school website to edit.' },
  { icon: TrendingUp, title: 'Enrolment forecast', body: 'Estimates next session’s admissions from your own records.' },
  { icon: MessageCircle, title: 'Answers parents’ questions', body: 'Replies from the knowledge base your school writes.' },
];

function SpotCard({ icon: Icon, title, body, i }: { icon: React.ElementType; title: string; body: string; i: number }) {
  const t = useT();
  const ty = useType();
  const ref = useRef<HTMLLIElement>(null);
  const onMove = (e: React.MouseEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !ref.current) return;
    ref.current.style.setProperty('--x', `${e.clientX - r.left}px`);
    ref.current.style.setProperty('--y', `${e.clientY - r.top}px`);
  };
  return (
    <motion.li
      ref={ref}
      onMouseMove={onMove}
      initial={{ opacity: 0, scale: 0.94, y: 18 }}
      whileInView={{ opacity: 1, scale: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, ease: EASE, delay: (i % 3) * 0.08 + Math.floor(i / 3) * 0.05 }}
      className="group relative rounded-[18px] p-6 overflow-hidden"
      style={{ background: C.darkCard, border: `1px solid ${C.darkLine}` }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: 'radial-gradient(260px circle at var(--x, 50%) var(--y, 50%), rgba(245,119,34,0.16), transparent 70%)' }}
      />
      <span className="relative w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(245,119,34,0.12)', color: '#fdba74' }}>
        <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden />
      </span>
      <p className="relative mt-5 text-[16px]" style={{ ...ty.h3, color: C.darkText }}>{t(title)}</p>
      <p className="relative mt-1.5 text-[14px]" style={{ ...ty.body, color: C.darkText2 }}>{t(body)}</p>
    </motion.li>
  );
}

function AdmissionChat() {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: '-100px' });
  const calm = useCalm();
  const [stage, setStage] = useState(calm ? 2 : 0);
  useEffect(() => {
    if (!seen || calm) return;
    const a = setTimeout(() => setStage(1), 500);
    const b = setTimeout(() => setStage(2), 1500);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [seen, calm]);
  return (
    <div ref={ref} className="rounded-[20px] p-6 h-full flex flex-col" style={{ background: C.darkCard, border: `1px solid ${C.darkLine}` }}>
      <p className="flex items-center gap-2 text-xs" style={{ color: C.darkText2 }}>
        <span className="w-2 h-2 rounded-full bg-[#22c55e]" aria-hidden />
        {t('Admission assistant on your website')}
      </p>
      <div className="mt-6 space-y-3 flex-1 min-h-[180px]" aria-live="polite">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={seen ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.4, ease: EASE }}
          className="ml-auto max-w-[80%] w-fit rounded-2xl rounded-br-md px-4 py-2.5 text-[15px] text-white"
          style={{ background: C.button }}
        >
          {t('When is the last date for Class 6 admission?')}
        </motion.div>
        <AnimatePresence mode="wait">
          {stage === 1 && (
            <motion.div key="dots" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-fit rounded-2xl rounded-bl-md px-4 py-3 flex gap-1" style={{ background: '#292524' }} aria-hidden>
              {[0, 1, 2].map((d) => (
                <motion.span key={d} className="w-1.5 h-1.5 rounded-full bg-[#a8a29e]" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: 1, delay: d * 0.15 }} />
              ))}
            </motion.div>
          )}
          {stage === 2 && (
            <motion.div
              key="answer"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="max-w-[88%] w-fit rounded-2xl rounded-bl-md px-4 py-3 text-[15px] leading-relaxed"
              style={{ background: '#292524', color: '#e7e5e4' }}
            >
              {t('Admission forms for Class 6 are open until 15 January. The fee is ৳500 and the test is on 20 January. You can apply online from our website.')}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-6 text-xs" style={{ color: '#a8a29e' }}>{t('Answers come from the knowledge base your school writes.')}</p>
    </div>
  );
}

export function AiSection() {
  const t = useT();
  const ty = useType();
  const calm = useCalm();
  const shotRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: shotRef, offset: ['start end', 'center center'] });
  const scale = useTransform(scrollYProgress, [0, 1], calm ? [1, 1] : [0.88, 1]);
  const y = useTransform(scrollYProgress, [0, 1], calm ? [0, 0] : [60, 0]);

  return (
    <section id="ai" className="scroll-mt-20 relative overflow-hidden py-24 md:py-36" style={{ background: C.dark }}>
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none opacity-[0.5]"
        style={{
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 60% 50% at 50% 30%, #000, transparent 80%)',
          WebkitMaskImage: 'radial-gradient(ellipse 60% 50% at 50% 30%, #000, transparent 80%)',
        }}
      />
      <div aria-hidden className="absolute left-1/2 -translate-x-1/2 top-[260px] w-[1000px] h-[600px] pointer-events-none" style={{ background: 'radial-gradient(closest-side, rgba(245,119,34,0.22), rgba(245,119,34,0) 70%)', filter: 'blur(30px)' }} />

      <div className="relative mx-auto max-w-6xl px-6">
        <SectionHead
          center
          dark
          eyebrow={t('AI built in')}
          title={t('An assistant that knows your school')}
          body={t('It spots students who need help, drafts messages and report-card comments, forecasts admissions and answers parents’ questions. Every AI task can be switched on or off, with a monthly limit you set.')}
        />

        <motion.div ref={shotRef} style={{ scale, y }} className="relative mt-16 mx-auto max-w-5xl">
          <ZoomShot
            dark
            name="ai-risk"
            alt={t('AI academic risk: each student gets a score from attendance, marks, missed assignments and late arrivals, with the main factors explained')}
          />
          {/* Summary seen on that screen: high, medium and low risk */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.3 }}
            className="hidden md:flex absolute -left-8 lg:-left-16 bottom-10 gap-1 rounded-2xl p-1.5"
            style={{ background: 'rgba(28,25,23,0.92)', border: `1px solid ${C.darkLine}`, boxShadow: '0 30px 60px -20px rgba(0,0,0,0.7)', backdropFilter: 'blur(10px)' }}
          >
            {[
              { n: 1, label: 'High risk', c: '#f87171' },
              { n: 21, label: 'Medium risk', c: '#fbbf24' },
              { n: 398, label: 'Low risk', c: '#4ade80' },
            ].map((r) => (
              <div key={r.label} className="px-4 py-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <p className="flex items-center gap-1.5 text-[11px]" style={{ color: C.darkText2 }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: r.c }} aria-hidden /> {t(r.label)}
                </p>
                <Counter to={r.n} className="block mt-0.5 text-[22px] font-semibold" style={{ color: C.darkText }} />
              </div>
            ))}
          </motion.div>
        </motion.div>

        <ul className="mt-20 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {AI_CARDS.map((c, i) => (
            <SpotCard key={c.title} {...c} i={i} />
          ))}
        </ul>

        <div className="mt-4 grid md:grid-cols-2 gap-3">
          <Reveal><AdmissionChat /></Reveal>
          <Reveal delay={0.06}>
            <div className="rounded-[20px] p-6 h-full" style={{ background: C.darkCard, border: `1px solid ${C.darkLine}` }}>
              <p className="text-[17px]" style={{ ...ty.h3, color: C.darkText }}>{t('You stay in control')}</p>
              <ul className="mt-5 space-y-4">
                {[
                  'Each AI task is switched on or off in Settings.',
                  'A monthly limit you set, with usage you can see.',
                  'Anything for guardians or students is reviewed by staff first.',
                  'English and Bangla',
                ].map((x) => (
                  <li key={x} className="flex gap-3 text-[15px]" style={{ ...ty.body, color: C.darkText2 }}>
                    <Check className="w-4 h-4 mt-1 shrink-0" strokeWidth={2.25} style={{ color: '#fdba74' }} aria-hidden />
                    {t(x)}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// B, D, E. Admissions CRM, website builder, chat: a sideways-scrolling
// showcase on large screens (pinned), stacked rows on phones and for
// visitors who ask for reduced motion.
// ════════════════════════════════════════════════════════════════════════════

type Panel = {
  id: string;
  label: string;
  eyebrow: string;
  title: string;
  body: string;
  bullets: string[];
  shot: string;
  alt: string;
  overlay?: { shot: string; alt: string };
};

const PANELS: Panel[] = [
  {
    id: 'crm',
    label: 'Admissions',
    eyebrow: 'Admissions CRM',
    title: 'Never lose an admission enquiry again',
    body: 'Every call, walk-in and website enquiry lands on one board. Move families from first call to admitted student, with tasks so nobody forgets to follow up.',
    bullets: ['Public enquiry form on your website', 'Pipeline stages and follow-up tasks', 'Funnel and conversion report'],
    shot: 'crm-board',
    alt: 'The admissions board: enquiries in columns New, Contacted, Visit scheduled and Applied, with follow-ups and overdue tasks',
  },
  {
    id: 'website',
    label: 'Website',
    eyebrow: 'Website builder',
    title: 'Your school website, built in the same app',
    body: 'Notices, results, admission circulars and photo albums go live from the dashboard. Start from an AI draft, connect your own domain, even sell books or run online courses.',
    bullets: ['Generate a site with AI', 'Your own domain', 'Online shop and courses'],
    shot: 'site-builder',
    alt: 'The website builder: pages with publish status, design, navigation, shop and courses',
    overlay: { shot: 'site-home', alt: 'A school website made with the builder, with menu, welcome banner and Bangla / English switch' },
  },
  {
    id: 'chat',
    label: 'Communication',
    eyebrow: 'Chat and communication',
    title: 'Talk to every family from one place',
    body: 'Teachers and parents chat in the app. Notices, SMS, email and meeting bookings all go out from the same place.',
    bullets: ['Direct messages', 'Notice board', 'SMS and email campaigns'],
    shot: 'chat',
    alt: 'Direct messages between the principal and staff',
  },
];

function PanelText({ p }: { p: Panel }) {
  const t = useT();
  const ty = useType();
  return (
    <div>
      <Eyebrow>{t(p.eyebrow)}</Eyebrow>
      <h2 className="mt-4 text-[30px] md:text-[40px] max-w-[16ch]" style={{ ...ty.h2, color: C.text }}>{t(p.title)}</h2>
      <p className="mt-5 text-[17px] max-w-[44ch]" style={{ ...ty.lead, color: C.text2 }}>{t(p.body)}</p>
      <ul className="mt-7 space-y-3">
        {p.bullets.map((b) => (
          <li key={b} className="flex gap-3 text-[16px]" style={{ ...ty.body, color: C.text }}>
            <span className="mt-1 w-5 h-5 rounded-full shrink-0 flex items-center justify-center" style={{ background: C.accentSoft }}>
              <Check className="w-3 h-3" strokeWidth={3} style={{ color: C.button }} aria-hidden />
            </span>
            {t(b)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PanelShot({ p }: { p: Panel }) {
  const t = useT();
  return (
    <div className="relative">
      <ZoomShot name={p.shot} alt={t(p.alt)} />
      {p.overlay && (
        <div className="hidden md:block absolute -left-10 -bottom-10 w-[46%] rounded-xl overflow-hidden bg-white pointer-events-none" style={{ border: `1px solid ${C.line}`, boxShadow: '0 30px 60px -20px rgba(12,10,9,0.35)' }}>
          <Shot name={p.overlay.shot} alt={t(p.overlay.alt)} />
        </div>
      )}
    </div>
  );
}

export function PlatformShowcase() {
  const t = useT();
  const desktop = useIsDesktop();
  const calm = useCalm();
  const pinned = desktop && !calm;
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const n = PANELS.length;
  const x = useTransform(scrollYProgress, [0.05, 0.95], ['0vw', `-${(n - 1) * 100}vw`]);
  const [active, setActive] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (v) => setActive(Math.min(n - 1, Math.max(0, Math.round(((v - 0.05) / 0.9) * (n - 1))))));

  if (!pinned) {
    return (
      <section id="platform" className="relative">
        {PANELS.map((p, i) => (
          <div key={p.id} id={p.id} className="scroll-mt-20 py-20 md:py-28" style={{ background: i % 2 ? C.alt : C.page }}>
            <div className="mx-auto max-w-6xl px-6 grid gap-12">
              <Reveal><PanelText p={p} /></Reveal>
              <Reveal delay={0.05}><PanelShot p={p} /></Reveal>
            </div>
          </div>
        ))}
      </section>
    );
  }

  return (
    <section id="platform" ref={ref} className="relative" style={{ height: `${n * 100}vh` }}>
      {/* Anchors so header and footer links land on each panel */}
      {PANELS.map((p, i) => (
        <span key={p.id} id={p.id} className="absolute left-0 w-px h-px" style={{ top: `${(0.05 + (i * 0.9) / (n - 1)) * ((n - 1) / n) * 100}%` }} aria-hidden />
      ))}
      <div className="sticky top-0 h-screen overflow-hidden flex flex-col" style={{ background: C.alt, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
        <div className="mx-auto w-full max-w-6xl px-6 pt-24 flex items-center gap-6">
          {PANELS.map((p, i) => (
            <div key={p.id} className="flex-1">
              <p className="text-sm font-medium transition-colors duration-300" style={{ color: i === active ? C.text : C.muted }}>
                {String(i + 1).padStart(2, '0')} · {t(p.label)}
              </p>
              <span className="mt-2 block h-0.5 rounded-full overflow-hidden" style={{ background: C.line }}>
                <motion.span className="block h-full" style={{ background: C.button, transformOrigin: '0 50%' }} animate={{ scaleX: i <= active ? 1 : 0 }} transition={{ duration: 0.4, ease: EASE }} />
              </span>
            </div>
          ))}
        </div>
        <motion.div className="flex flex-1 items-center" style={{ x, width: `${n * 100}vw` }}>
          {PANELS.map((p) => (
            <div key={p.id} className="w-screen shrink-0">
              <div className="mx-auto max-w-6xl px-6 grid grid-cols-[4fr_7fr] gap-14 items-center">
                <PanelText p={p} />
                <div className="max-h-[64vh] [&_img]:max-h-[60vh] [&_img]:object-cover [&_img]:object-left-top">
                  <PanelShot p={p} />
                </div>
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Every feature: filter by group, search, animated grid
// ════════════════════════════════════════════════════════════════════════════

type Cat = 'Academics' | 'Finance' | 'People' | 'Communication' | 'Website' | 'AI' | 'Madrasa' | 'Operations' | 'Platform';
const MODULES: Array<{ icon: React.ElementType; name: string; cat: Cat }> = [
  // Academics
  { icon: School, name: 'Classes, sections and shifts', cat: 'Academics' },
  { icon: BookCopy, name: 'Subjects and session years', cat: 'Academics' },
  { icon: ClipboardCheck, name: 'Daily attendance', cat: 'Academics' },
  { icon: ListChecks, name: 'Subject-wise attendance', cat: 'Academics' },
  { icon: CalendarRange, name: 'Class timetable', cat: 'Academics' },
  { icon: ClipboardList, name: 'Exams and exam routine', cat: 'Academics' },
  { icon: Award, name: 'Marks, GPA and grading scales', cat: 'Academics' },
  { icon: FileText, name: 'Report cards and transcripts', cat: 'Academics' },
  { icon: TrendingUp, name: 'Merit list and class performance', cat: 'Academics' },
  { icon: BookOpenText, name: 'Lecture notes and assignments', cat: 'Academics' },
  { icon: GraduationCap, name: 'Promotion to the next class', cat: 'Academics' },
  { icon: CalendarDays, name: 'Holidays calendar', cat: 'Academics' },
  // Finance
  { icon: Receipt, name: 'Fee invoices and receipts', cat: 'Finance' },
  { icon: Banknote, name: 'Counter fee collection', cat: 'Finance' },
  { icon: CalendarRange, name: 'Monthly fee generation', cat: 'Finance' },
  { icon: ClipboardList, name: 'Bulk class invoicing', cat: 'Finance' },
  { icon: HandCoins, name: 'Concessions and scholarships', cat: 'Finance' },
  { icon: AlarmClock, name: 'Late fines and overdue reminders', cat: 'Finance' },
  { icon: CreditCard, name: 'bKash and Nagad TrxID payments', cat: 'Finance' },
  { icon: Filter, name: 'Dues and defaulter lists', cat: 'Finance' },
  { icon: Landmark, name: 'Ledger, cash book, income and expense', cat: 'Finance' },
  { icon: Wallet, name: 'Payroll and payslips', cat: 'Finance' },
  { icon: Printer, name: 'Printable invoice and receipt designs', cat: 'Finance' },
  // People
  { icon: UserPlus, name: 'Admission wizard and online admission', cat: 'People' },
  { icon: Users, name: 'Student profiles and documents', cat: 'People' },
  { icon: Contact, name: 'Guardians and family profiles', cat: 'People' },
  { icon: Building2, name: 'Teachers and staff records', cat: 'People' },
  { icon: ScanLine, name: 'Staff attendance', cat: 'People' },
  { icon: CalendarDays, name: 'Leave requests and approvals', cat: 'People' },
  { icon: Contact2, name: 'ID cards with QR verification', cat: 'People' },
  { icon: QrCode, name: 'QR check-in kiosk', cat: 'People' },
  { icon: Upload, name: 'Bulk import and bulk edit', cat: 'People' },
  // Communication
  { icon: MessagesSquare, name: 'Direct messages', cat: 'Communication' },
  { icon: Megaphone, name: 'Notice board', cat: 'Communication' },
  { icon: Bell, name: 'In-app, email and SMS notifications', cat: 'Communication' },
  { icon: Mail, name: 'SMS and email campaigns', cat: 'Communication' },
  { icon: CalendarDays, name: 'Parent-teacher appointments', cat: 'Communication' },
  { icon: CalendarRange, name: 'Events calendar', cat: 'Communication' },
  { icon: Activity, name: 'Admissions CRM pipeline', cat: 'Communication' },
  // Website
  { icon: LayoutTemplate, name: 'Website pages and block editor', cat: 'Website' },
  { icon: Newspaper, name: 'Blog, forms and media library', cat: 'Website' },
  { icon: Globe, name: 'Custom domain', cat: 'Website' },
  { icon: Store, name: 'Online shop', cat: 'Website' },
  { icon: GraduationCap, name: 'Online courses', cat: 'Website' },
  { icon: Sparkles, name: 'AI site generation and site import', cat: 'Website' },
  // AI
  { icon: ShieldAlert, name: 'Academic, attendance and fee risk', cat: 'AI' },
  { icon: Send, name: 'Message and comment drafts', cat: 'AI' },
  { icon: TrendingUp, name: 'Enrolment forecast and teacher workload', cat: 'AI' },
  { icon: MessageCircle, name: 'Knowledge assistant and guardian chat', cat: 'AI' },
  { icon: UserPlus, name: 'Public admission assistant', cat: 'AI' },
  { icon: Eraser, name: 'Data clean-up', cat: 'AI' },
  // Madrasa
  { icon: BookOpenText, name: 'Hifz: Sabaq, Sabqi, Manzil', cat: 'Madrasa' },
  { icon: Award, name: 'Character points and badges', cat: 'Madrasa' },
  { icon: HeartHandshake, name: 'Donations, zakat and sadaqah funds', cat: 'Madrasa' },
  // Operations
  { icon: Library, name: 'Library with issue, return and fines', cat: 'Operations' },
  { icon: Package, name: 'Inventory and assets', cat: 'Operations' },
  { icon: Bus, name: 'Transport routes and fees', cat: 'Operations' },
  { icon: LineChart, name: 'Analytics dashboards', cat: 'Operations' },
  { icon: Mail, name: 'Scheduled email reports', cat: 'Operations' },
  { icon: Database, name: 'Full data export', cat: 'Operations' },
  // Platform
  { icon: Building2, name: 'Multiple branches and campuses', cat: 'Platform' },
  { icon: KeyRound, name: 'Roles and permissions', cat: 'Platform' },
  { icon: ShieldCheck, name: 'Two-factor login', cat: 'Platform' },
  { icon: SlidersHorizontal, name: 'Custom fields on any record', cat: 'Platform' },
  { icon: Code2, name: 'Developer API and webhooks', cat: 'Platform' },
  { icon: Search, name: 'Search and jump anywhere', cat: 'Platform' },
];
const CATS: Array<'All' | Cat> = ['All', 'Academics', 'Finance', 'People', 'Communication', 'Website', 'AI', 'Madrasa', 'Operations', 'Platform'];


export const MODULE_COUNT = MODULES.length;
export const MODULE_GROUPS = CATS.length - 1;

export function AllModules() {
  const t = useT();
  const ty = useType();
  const [cat, setCat] = useState<'All' | Cat>('All');
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return MODULES.filter(
      (m) => (cat === 'All' || m.cat === cat) && (!needle || m.name.toLowerCase().includes(needle) || t(m.name).toLowerCase().includes(needle)),
    );
  }, [cat, q, t]);
  const limited = cat === 'All' && !q && !all;
  const shown = limited ? list.slice(0, 12) : list;

  return (
    <section id="modules" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
          <SectionHead
            eyebrow={t('Everything included')}
            title={t('{n} features, one login', { n: MODULES.length })}
            body={t('Switch modules on or off in Settings to match your institution. Pick a group to see what is inside.')}
          />
          <Reveal className="w-full lg:w-[320px]">
            <label className="relative block">
              <span className="sr-only">{t('Search features')}</span>
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: C.muted }} aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('Search features')}
                className="w-full h-12 pl-10 pr-10 rounded-xl text-[15px] outline-none transition-shadow duration-150 focus:shadow-[0_0_0_3px_rgba(194,85,10,0.18)]"
                style={{ border: `1px solid ${C.line}`, background: '#fff', color: C.text }}
              />
              {q && (
                <button type="button" onClick={() => setQ('')} aria-label={t('Clear search')} className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[#f5f5f4]" style={{ color: C.muted }}>
                  <X className="w-4 h-4" />
                </button>
              )}
            </label>
          </Reveal>
        </div>

        <div className="mt-10 flex flex-wrap gap-2" role="tablist" aria-label={t('Module groups')}>
          {CATS.map((c) => {
            const on = c === cat;
            return (
              <button
                key={c}
                role="tab"
                aria-selected={on}
                onClick={() => setCat(c)}
                className="relative h-9 px-4 rounded-full text-sm font-medium cursor-pointer transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c2550a]"
                style={{ color: on ? '#fff' : C.text2, border: on ? '1px solid transparent' : `1px solid ${C.line}` }}
              >
                {on && <motion.span layoutId="lp-cat" className="absolute inset-0 rounded-full" style={{ background: C.text }} transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                <span className="relative">{t(c)}</span>
              </button>
            );
          })}
        </div>

        <motion.ul layout className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-3" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            {shown.map((m) => (
              <motion.li
                layout
                key={m.name}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
                transition={{ duration: 0.25, ease: EASE }}
                className="group flex items-center gap-3.5 rounded-2xl p-4 transition-[border-color,box-shadow] duration-200 hover:border-[#fbd5b5] hover:shadow-[0_10px_30px_-14px_rgba(194,85,10,0.35)]"
                style={{ border: `1px solid ${C.line}`, background: '#fff' }}
              >
                <span className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors duration-200 group-hover:bg-[#fff4ec]" style={{ background: C.alt, color: C.button }}>
                  <m.icon className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium" style={{ ...ty.body, lineHeight: 1.35, color: C.text }}>{t(m.name)}</span>
                  <span className="block text-xs mt-0.5" style={{ color: C.muted }}>{t(m.cat)}</span>
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>

        {shown.length === 0 && (
          <p className="mt-8 text-[15px]" style={{ color: C.text2 }}>{t('No feature matches that search.')}</p>
        )}
        {limited && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="mt-8 h-11 px-5 rounded-lg text-[15px] font-medium cursor-pointer transition-colors duration-150 hover:bg-[#fafaf9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c2550a]"
            style={{ color: C.text, border: `1px solid ${C.line}` }}
          >
            {t('Show all {n}', { n: MODULES.length })}
          </button>
        )}
        <p className="mt-8 text-sm" style={{ color: C.muted }}>{t('Everything works in Bangla and English, on a computer or a phone.')}</p>
      </div>
    </section>
  );
}
