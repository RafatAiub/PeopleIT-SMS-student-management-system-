import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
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
  SlidersVertical,
  Sparkles,
  Store,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, Eyebrow, Frame, Reveal, SectionHead, Shot, useType } from './kit';

// ════════════════════════════════════════════════════════════════════════════
// AI: the one dark section
// ════════════════════════════════════════════════════════════════════════════

const AI_GROUPS: Array<{ title: string; items: Array<{ icon: React.ElementType; label: string }> }> = [
  {
    title: 'Spots risk',
    items: [
      { icon: ShieldAlert, label: 'Academic risk' },
      { icon: CalendarRange, label: 'Attendance patterns' },
      { icon: Wallet, label: 'Fee risk' },
      { icon: Gauge, label: 'Teacher workload' },
    ],
  },
  {
    title: 'Writes drafts',
    items: [
      { icon: Send, label: 'Message drafts' },
      { icon: PenLine, label: 'Report-card comments' },
      { icon: Globe, label: 'AI website generation' },
      { icon: Eraser, label: 'Data clean-up' },
    ],
  },
  {
    title: 'Answers questions',
    items: [
      { icon: BookOpenText, label: 'Staff knowledge assistant' },
      { icon: MessageCircle, label: 'Guardian chat' },
      { icon: UserPlus, label: 'Admission assistant' },
      { icon: TrendingUp, label: 'Enrolment forecast' },
    ],
  },
];

function AdmissionChat() {
  const t = useT();
  return (
    <div className="rounded-[20px] p-6 h-full flex flex-col" style={{ background: C.darkCard, border: `1px solid ${C.darkLine}` }}>
      <p className="flex items-center gap-2 text-xs" style={{ color: C.darkText2 }}>
        <span className="w-2 h-2 rounded-full bg-[#22c55e]" aria-hidden />
        {t('Admission assistant on your website')}
      </p>
      <div className="mt-6 space-y-3 flex-1">
        <div className="ml-auto max-w-[80%] w-fit rounded-2xl rounded-br-md px-4 py-2.5 text-[15px] text-white" style={{ background: C.button }}>
          {t('When is the last date for Class 6 admission?')}
        </div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.4, ease: EASE, delay: 0.4 }}
          className="max-w-[88%] w-fit rounded-2xl rounded-bl-md px-4 py-3 text-[15px] leading-relaxed"
          style={{ background: '#292524', color: '#e7e5e4' }}
        >
          {t('Admission forms for Class 6 are open until 15 January. The fee is ৳500 and the test is on 20 January. You can apply online from our website.')}
        </motion.div>
      </div>
      <p className="mt-6 text-xs" style={{ color: '#78716c' }}>{t('Answers come from the knowledge base your school writes.')}</p>
    </div>
  );
}

export function AiSection() {
  const t = useT();
  const ty = useType();
  return (
    <section id="ai" className="scroll-mt-20 relative overflow-hidden py-24 md:py-32" style={{ background: C.dark }}>
      <div
        aria-hidden
        className="absolute right-[-200px] top-[80px] w-[900px] h-[700px] pointer-events-none"
        style={{ background: 'radial-gradient(closest-side, rgba(245,119,34,0.18), rgba(245,119,34,0) 70%)', filter: 'blur(30px)' }}
      />
      <div className="relative mx-auto max-w-6xl px-6">
        <div className="grid lg:grid-cols-[1fr_1.25fr] gap-12 lg:gap-16 items-start">
          <div>
            <SectionHead
              dark
              eyebrow={t('AI built in')}
              title={t('An assistant that knows your school')}
              body={t('It spots students who need help, drafts messages and report-card comments, forecasts admissions and answers parents’ questions. Every AI task can be switched on or off, with a monthly limit you set.')}
            />
          </div>
          <Reveal delay={0.1} className="lg:-mr-[200px]">
            <Frame dark>
              <Shot
                name="ai-risk"
                alt={t('AI academic risk: each student gets a score from attendance, marks, missed assignments and late arrivals, with the main factors explained')}
              />
            </Frame>
          </Reveal>
        </div>

        <div className="mt-16 grid sm:grid-cols-3 gap-8 pt-10" style={{ borderTop: `1px solid ${C.darkLine}` }}>
              {AI_GROUPS.map((g, gi) => (
                <Reveal key={g.title} delay={gi * 0.06}>
                  <p className="text-[15px] font-semibold" style={{ ...ty.h3, color: C.darkText }}>{t(g.title)}</p>
                  <ul className="mt-3 space-y-2.5">
                    {g.items.map((it) => (
                      <li key={it.label} className="flex items-center gap-2.5 text-sm" style={{ color: C.darkText2 }}>
                        <it.icon className="w-4 h-4 shrink-0" strokeWidth={1.75} style={{ color: '#fdba74' }} aria-hidden />
                        {t(it.label)}
                      </li>
                    ))}
                  </ul>
                </Reveal>
              ))}
            </div>

        <div className="mt-12 grid md:grid-cols-2 gap-4">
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
// Side-by-side rows: admissions CRM, website builder, chat
// ════════════════════════════════════════════════════════════════════════════

function FeatureRow({
  id,
  eyebrow,
  title,
  body,
  bullets,
  shot,
  alt,
  flip,
  tint,
}: {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  bullets: string[];
  shot: string;
  alt: string;
  flip?: boolean;
  tint?: boolean;
}) {
  const t = useT();
  const ty = useType();
  return (
    <section id={id} className="scroll-mt-20 py-24 md:py-28 overflow-hidden" style={{ background: tint ? C.alt : C.page }}>
      <div className={`mx-auto max-w-6xl px-6 grid lg:grid-cols-[5fr_7fr] gap-12 lg:gap-16 items-center ${flip ? 'lg:[&>*:first-child]:order-2' : ''}`}>
        <div>
          <SectionHead eyebrow={eyebrow} title={title} body={body} />
          <Reveal delay={0.08}>
            <ul className="mt-8 space-y-3.5">
              {bullets.map((b) => (
                <li key={b} className="flex gap-3 text-[16px]" style={{ ...ty.body, color: C.text }}>
                  <span className="mt-1 w-5 h-5 rounded-full shrink-0 flex items-center justify-center" style={{ background: C.accentSoft }}>
                    <Check className="w-3 h-3" strokeWidth={3} style={{ color: C.button }} aria-hidden />
                  </span>
                  {t(b)}
                </li>
              ))}
            </ul>
            <a href="#modules" className="mt-8 inline-flex items-center gap-1.5 text-[15px] font-medium hover:gap-2.5 transition-all duration-150" style={{ color: C.button }}>
              {t('See all features')} <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden />
            </a>
          </Reveal>
        </div>
        <Reveal delay={0.05} className={flip ? 'lg:-ml-[160px]' : 'lg:-mr-[160px]'}>
          <Frame>
            <Shot name={shot} alt={t(alt)} />
          </Frame>
        </Reveal>
      </div>
    </section>
  );
}

export function CrmSection() {
  const t = useT();
  return (
    <FeatureRow
      id="crm"
      eyebrow={t('Admissions CRM')}
      title={t('Never lose an admission enquiry again')}
      body={t('Every call, walk-in and website enquiry lands on one board. Move families from first call to admitted student, with tasks so nobody forgets to follow up.')}
      bullets={['Public enquiry form on your website', 'Pipeline stages and follow-up tasks', 'Funnel and conversion report']}
      shot="crm-board"
      alt="The admissions board: enquiries in columns New, Contacted, Visit scheduled and Applied, with follow-ups and overdue tasks"
      tint
    />
  );
}

export function WebsiteSection() {
  const t = useT();
  return (
    <FeatureRow
      id="website"
      eyebrow={t('Website builder')}
      title={t('Your school website, built in the same app')}
      body={t('Notices, results, admission circulars and photo albums go live from the dashboard. Start from an AI draft, connect your own domain, even sell books or run online courses.')}
      bullets={['Generate a site with AI', 'Your own domain', 'Online shop and courses']}
      shot="site-home"
      alt="A school website made with the builder, with menu, welcome banner and Bangla / English switch"
      flip
    />
  );
}

export function CommsSection() {
  const t = useT();
  return (
    <FeatureRow
      id="chat"
      eyebrow={t('Chat and communication')}
      title={t('Talk to every family from one place')}
      body={t('Teachers and parents chat in the app. Notices, SMS, email and meeting bookings all go out from the same place.')}
      bullets={['Direct messages', 'Notice board', 'SMS and email campaigns']}
      shot="chat"
      alt="Direct messages between the principal and staff"
      tint
    />
  );
}

// ════════════════════════════════════════════════════════════════════════════
// Every feature, filterable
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
  const ty = useType();
  const [cat, setCat] = useState<'All' | Cat>('All');
  const [all, setAll] = useState(false);
  const list = useMemo(() => (cat === 'All' ? MODULES : MODULES.filter((m) => m.cat === cat)), [cat]);
  const shown = all || cat !== 'All' ? list : list.slice(0, 12);
  return (
    <section id="modules" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHead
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
                className="h-9 px-4 rounded-full text-sm font-medium cursor-pointer transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c2550a]"
                style={on ? { background: C.text, color: '#fff' } : { background: C.page, color: C.text2, border: `1px solid ${C.line}` }}
              >
                {t(c)}
              </button>
            );
          })}
        </div>
        <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-4">
          {shown.map((m) => (
            <li key={m.name} className="flex items-start gap-3 text-[15px]" style={{ ...ty.body, color: C.text }}>
              <Check className="w-4 h-4 mt-1 shrink-0" strokeWidth={2.25} style={{ color: C.button }} aria-hidden />
              {t(m.name)}
            </li>
          ))}
        </ul>
        {cat === 'All' && !all && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="mt-10 h-11 px-5 rounded-lg text-[15px] font-medium cursor-pointer transition-colors duration-150 hover:bg-[#fafaf9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c2550a]"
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
