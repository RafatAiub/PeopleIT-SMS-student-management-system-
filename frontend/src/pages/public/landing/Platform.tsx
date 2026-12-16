import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  Activity,
  AlarmClock,
  Award,
  Banknote,
  Bell,
  BookCopy,
  BookOpenText,
  Brain,
  Building2,
  Bus,
  CalendarDays,
  CalendarRange,
  LineChart,
  ClipboardCheck,
  ClipboardList,
  Code2,
  Contact,
  CreditCard,
  Database,
  Download,
  Eraser,
  FileText,
  Filter,
  FormInput,
  Gauge,
  Globe,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Contact2,
  Image,
  KeyRound,
  Landmark,
  LayoutTemplate,
  Library,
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
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  Wallet,
  Webhook,
} from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, Reveal, SectionTitle, Shot, Tick, Window } from './kit';

// ════════════════════════════════════════════════════════════════════════════
// AI
// ════════════════════════════════════════════════════════════════════════════

/** Types a string out once it is in view. */
function useTypewriter(text: string, start: boolean, speed = 22) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (!start || reduce) {
      if (reduce) setN(text.length);
      return;
    }
    setN(0);
    const id = setInterval(() => setN((v) => (v >= text.length ? v : v + 1)), speed);
    return () => clearInterval(id);
  }, [text, start, reduce, speed]);
  return text.slice(0, n);
}

function AssistantChat() {
  const t = useT();
  const ref = React.useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-120px' });
  const [phase, setPhase] = useState(0); // 0 question, 1 thinking, 2 answer
  useEffect(() => {
    if (!inView) return;
    const a = setTimeout(() => setPhase(1), 900);
    const b = setTimeout(() => setPhase(2), 2100);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [inView]);
  const answer = useTypewriter(
    t('Admission forms for Class 6 are open until 15 January. The fee is ৳500 and the test is on 20 January. You can apply online from our website.'),
    phase === 2,
  );
  return (
    <div ref={ref} className="rounded-2xl p-5 h-full flex flex-col" style={{ background: '#2a2621', border: '1px solid rgba(247,244,238,0.08)' }}>
      <div className="flex items-center gap-2 text-xs" style={{ color: '#aaa398' }}>
        <span className="w-2 h-2 rounded-full" style={{ background: '#4cc38a' }} />
        {t('Admission assistant on your website')}
      </div>
      <div className="mt-5 space-y-3 flex-1">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={inView ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.4, ease: EASE, delay: 0.2 }}
          className="ml-auto max-w-[80%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm"
          style={{ background: C.accent, color: C.ink }}
        >
          {t('When is the last date for Class 6 admission?')}
        </motion.div>
        <AnimatePresence mode="wait">
          {phase === 1 && (
            <motion.div key="dots" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex gap-1 rounded-2xl rounded-bl-md px-4 py-3" style={{ background: '#3a352e' }}>
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: '#cfc6b8' }} animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
              ))}
            </motion.div>
          )}
          {phase === 2 && (
            <motion.div key="answer" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="max-w-[88%] rounded-2xl rounded-bl-md px-4 py-3 text-sm leading-relaxed" style={{ background: '#3a352e', color: '#efe9de' }}>
              {answer}
              <span className="inline-block w-1.5 h-4 align-middle ml-0.5 animate-pulse" style={{ background: answer.length ? '#cfc6b8' : 'transparent' }} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-4 text-[11px]" style={{ color: '#8a847a' }}>{t('Answers come from the knowledge base your school writes.')}</p>
    </div>
  );
}

const AI_LIST: Array<{ icon: React.ElementType; title: string }> = [
  { icon: ShieldAlert, title: 'Academic risk' },
  { icon: CalendarRange, title: 'Attendance patterns' },
  { icon: Wallet, title: 'Fee risk' },
  { icon: Send, title: 'Message drafts' },
  { icon: Gauge, title: 'Teacher workload' },
  { icon: TrendingUp, title: 'Enrolment forecast' },
  { icon: BookOpenText, title: 'Staff knowledge assistant' },
  { icon: MessageCircle, title: 'Guardian chat' },
  { icon: UserPlus, title: 'Admission assistant' },
  { icon: PenLine, title: 'Report-card comments' },
  { icon: Eraser, title: 'Data clean-up' },
  { icon: Globe, title: 'AI website generation' },
];

export function AiSection() {
  const t = useT();
  return (
    <section id="ai" className="scroll-mt-20 relative overflow-hidden py-24 md:py-32" style={{ background: C.ink }}>
      <div aria-hidden className="absolute inset-0 pointer-events-none opacity-60" style={{ backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent 35px, rgba(247,244,238,0.04) 35px, rgba(247,244,238,0.04) 36px)' }} />
      <div className="relative mx-auto max-w-6xl px-6">
        <SectionTitle
          dark
          eyebrow={t('AI built in')}
          title={t('An assistant that knows your school')}
          body={t('It spots students who need help, drafts messages and report-card comments, forecasts admissions and answers parents’ questions. Every AI task can be switched on or off, with a monthly limit you set.')}
        />

        <div className="mt-14 grid md:grid-cols-5 gap-4">
          <Reveal className="md:col-span-2"><AssistantChat /></Reveal>
          <Reveal className="md:col-span-3" delay={0.08}>
            <div className="rounded-2xl p-6 h-full" style={{ background: '#2a2621', border: '1px solid rgba(247,244,238,0.08)' }}>
              <p className="text-sm font-medium" style={{ color: '#efe9de' }}>{t('What the AI does for you')}</p>
              <ul className="mt-5 grid sm:grid-cols-2 gap-x-6 gap-y-3.5">
                {AI_LIST.map((a) => (
                  <li key={a.title} className="flex items-center gap-2.5 text-sm" style={{ color: '#cfc6b8' }}>
                    <a.icon className="w-4 h-4 shrink-0" strokeWidth={1.5} style={{ color: '#ffb27d' }} aria-hidden />
                    {t(a.title)}
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-xs" style={{ color: '#8a847a' }}>{t('English and Bangla')} · {t('The teacher reviews every draft before it is used.')}</p>
            </div>
          </Reveal>
        </div>

        <Reveal delay={0.1} className="mt-4 block">
          <Window title={`PeopleNIT SMS · ${t('AI Assistant')}`}>
            <Shot src="ai-risk" alt={t('AI academic risk: each student gets a score from attendance, marks, missed assignments and late arrivals, with the main factors explained')} />
          </Window>
        </Reveal>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Admissions CRM: a card walks through the pipeline
// ════════════════════════════════════════════════════════════════════════════

export function CrmSection() {
  const t = useT();
  const features: Array<{ icon: React.ElementType; title: string }> = [
    { icon: FormInput, title: 'Public enquiry form on your website' },
    { icon: ListChecks, title: 'Pipeline stages and follow-up tasks' },
    { icon: Activity, title: 'Timeline of every call and visit' },
    { icon: Contact, title: 'Duplicate check and merge' },
    { icon: LineChart, title: 'Funnel and conversion report' },
    { icon: UserPlus, title: 'Online admission form with approval' },
  ];

  return (
    <section id="crm" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <SectionTitle
          eyebrow={t('Admissions CRM')}
          title={t('Never lose an admission enquiry again')}
          body={t('Every call, walk-in and website enquiry lands on one board. Move families from first call to admitted student, with tasks so nobody forgets to follow up.')}
        />
        <Reveal className="mt-12 block">
          <Window title={`PeopleNIT SMS · ${t('Admissions')}`}>
            <Shot src="admissions" alt={t('The admissions board: enquiries in columns New, Contacted, Visit scheduled and Applied, with follow-ups and overdue tasks')} />
          </Window>
        </Reveal>
        <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
          {features.map((f, i) => (
            <Reveal key={f.title} delay={i * 0.05}>
              <li className="flex items-center gap-3 text-[15px]" style={{ color: C.text }}>
                <f.icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.5} style={{ color: C.button }} aria-hidden />
                {t(f.title)}
              </li>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Website builder: the school site assembles itself
// ════════════════════════════════════════════════════════════════════════════

export function WebsiteSection() {
  const t = useT();
  const chips: Array<{ icon: React.ElementType; label: string }> = [
    { icon: LayoutTemplate, label: 'Page editor with blocks' },
    { icon: Sparkles, label: 'Generate a site with AI' },
    { icon: Newspaper, label: 'Blog and notices' },
    { icon: FormInput, label: 'Forms' },
    { icon: Image, label: 'Photo albums and media' },
    { icon: Download, label: 'Downloads and circulars' },
    { icon: Globe, label: 'Your own domain' },
    { icon: ShoppingBag, label: 'Shop' },
    { icon: GraduationCap, label: 'Online courses' },
    { icon: Upload, label: 'Import an existing site' },
    { icon: Code2, label: 'Custom code modules' },
    { icon: Users, label: 'Committee and staff pages' },
  ];
  return (
    <section id="website" className="scroll-mt-20 py-24 md:py-32" style={{ background: C.card, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
      <div className="mx-auto max-w-6xl px-6 grid gap-12">
        <div>
          <SectionTitle
            eyebrow={t('Website builder')}
            title={t('Your school website, built in the same app')}
            body={t('Notices, results, admission circulars and photo albums go live from the dashboard. Start from an AI draft, connect your own domain, even sell books or run online courses.')}
          />
          <Reveal delay={0.1}>
            <ul className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3">
              {chips.map((c) => (
                <li key={c.label} className="flex items-center gap-2.5 text-sm" style={{ color: C.text }}>
                  <c.icon className="w-4 h-4 shrink-0" strokeWidth={1.5} style={{ color: C.button }} aria-hidden />
                  {t(c.label)}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <Reveal delay={0.1}>
          <Window title="your-school.edu.bd">
            <Shot src="website" alt={t('A school website made with the builder, with menu, welcome banner and Bangla / English switch')} />
          </Window>
        </Reveal>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Chat and communication
// ════════════════════════════════════════════════════════════════════════════

export function CommsSection() {
  const t = useT();
  const tools: Array<{ icon: React.ElementType; title: string; body: string }> = [
    { icon: MessagesSquare, title: 'Direct messages', body: 'One-to-one chat between staff, teachers and parents' },
    { icon: Megaphone, title: 'Notice board', body: 'Notices for everyone, or just teachers, guardians or students' },
    { icon: Bell, title: 'Notifications', body: 'In the app, by email and by SMS, with editable templates' },
    { icon: Mail, title: 'SMS and email campaigns', body: 'Send to a class, a role or a saved group, now or on a schedule' },
    { icon: CalendarDays, title: 'Parent-teacher meetings', body: 'Slots, bookings and reminders for parents’ day' },
    { icon: CalendarRange, title: 'Events calendar', body: 'Exams, holidays and school events in one calendar' },
  ];
  return (
    <section id="chat" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6 grid gap-12">
        <Reveal className="order-2">
          <Window title={`PeopleNIT SMS · ${t('Messages')}`}>
            <Shot src="messages" alt={t('Direct messages between the principal and staff')} />
          </Window>
        </Reveal>
        <div className="order-1">
          <SectionTitle
            eyebrow={t('Chat and communication')}
            title={t('Talk to every family from one place')}
            body={t('Teachers and parents chat in the app. Notices, SMS, email and meeting bookings all go out from the same place.')}
          />
          <ul className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
            {tools.map((x, i) => (
              <Reveal key={x.title} delay={i * 0.05}>
                <li className="flex gap-3">
                  <x.icon className="w-[18px] h-[18px] mt-0.5 shrink-0" strokeWidth={1.5} style={{ color: C.button }} aria-hidden />
                  <div>
                    <p className="text-[15px] font-medium" style={{ color: C.text }}>{t(x.title)}</p>
                    <p className="text-sm" style={{ color: C.text2 }}>{t(x.body)}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Every module, filterable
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

export function AllModules() {
  const t = useT();
  const [cat, setCat] = useState<'All' | Cat>('All');
  const list = useMemo(() => (cat === 'All' ? MODULES : MODULES.filter((m) => m.cat === cat)), [cat]);
  return (
    <section id="modules" className="scroll-mt-20 py-24 md:py-32" style={{ background: C.raised }}>
      <div className="mx-auto max-w-6xl px-6">
        <SectionTitle
          eyebrow={t('Everything included')}
          title={t('{n} features, one login', { n: MODULES.length })}
          body={t('Switch modules on or off in Settings to match your institution. Pick a group to see what is inside.')}
        />
        <div className="mt-10 flex flex-wrap gap-2" role="tablist" aria-label={t('Module groups')}>
          {CATS.map((c) => {
            const on = c === cat;
            return (
              <button
                key={c}
                role="tab"
                aria-selected={on}
                onClick={() => setCat(c)}
                className="relative h-10 px-4 rounded-full text-sm cursor-pointer focus-visible:outline focus-visible:outline-2"
                style={{ color: on ? '#f7f4ee' : C.text2, outlineColor: C.button }}
              >
                {on && <motion.span layoutId="module-chip" className="absolute inset-0 rounded-full" style={{ background: C.ink }} transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                {!on && <span className="absolute inset-0 rounded-full" style={{ border: `1px solid rgba(31,27,22,0.14)` }} />}
                <span className="relative">{t(c)}</span>
              </button>
            );
          })}
        </div>
        <motion.ul layout className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <AnimatePresence mode="popLayout">
            {list.map((m) => (
              <motion.li
                layout
                key={m.name}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.25, ease: EASE }}
                className="rounded-xl px-4 h-14 flex items-center gap-3"
                style={{ background: C.card, border: `1px solid ${C.line}` }}
              >
                <m.icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.5} style={{ color: C.button }} aria-hidden />
                <span className="text-sm flex-1" style={{ color: C.text }}>{t(m.name)}</span>
                <span className="hidden sm:inline text-[11px] font-mono" style={{ color: C.muted }}>{t(m.cat)}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
        <p className="mt-6 text-sm flex items-center gap-2" style={{ color: C.text2 }}>
          <Tick /> {t('Everything works in Bangla and English, on a computer or a phone.')}
        </p>
      </div>
    </section>
  );
}
