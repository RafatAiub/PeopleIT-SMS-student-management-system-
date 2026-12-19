import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion, useMotionValueEvent, useScroll, useSpring } from 'framer-motion';
import { Languages, Menu, X } from 'lucide-react';
import { LogoMark } from '../../components/common/LogoMark';
import { useLocaleStore, useT } from '@/i18n';
import { C, EASE, FONT_BODY, FONT_HEAD, LightboxProvider, PrimaryButton } from './landing/kit';
import { Hero } from './landing/Hero';
import { FinanceSection, SchoolShowcase } from './landing/Showcase';
import { ClosingCta, Faq, ParentsAndMadrasa } from './landing/Sections';
import { AiSection, AllModules, PlatformShowcase } from './landing/Platform';
import { GetStarted } from './landing/Steps';
import { Pricing } from './landing/Pricing';

/**
 * Public front page (logged-out visitors at "/").
 * v6 (black-and-red rebrand, FairLaunch-style). v5: premium SaaS presentation of real 2x app screenshots: line-by-line
 * hero, scroll-tilted dashboard, sticky school showcase, finance wipe-in,
 * dark AI section, sideways-scrolling admissions / website / chat, parallax
 * phones, searchable feature grid, lightbox on every large screenshot. Facts only: every feature shown exists. Motion respects the
 * visitor's reduced-motion setting (MotionConfig).
 */

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#finance', label: 'Fees' },
  { href: '#ai', label: 'AI' },
  { href: '#crm', label: 'Admissions' },
  { href: '#madrasa', label: 'Madrasa' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];
// Which header link lights up while each section is on screen.
const SECTION_NAV: Record<string, string> = {
  features: '#features',
  finance: '#finance',
  ai: '#ai',
  platform: '#crm',
  madrasa: '#madrasa',
  modules: '#features',
  pricing: '#pricing',
  faq: '#faq',
};

function useActiveSection() {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const els = Object.keys(SECTION_NAV)
      .map((id) => document.getElementById(id))
      .filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(SECTION_NAV[e.target.id]);
        });
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return active;
}

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 200, damping: 40, restDelta: 0.001 });
  return (
    <motion.div
      aria-hidden
      className="fixed left-0 right-0 top-0 h-[3px] z-50 origin-left"
      style={{ scaleX, background: C.brand }}
    />
  );
}

function LangSwitch() {
  const { lang, setLang } = useLocaleStore();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
      className="inline-flex items-center gap-2 h-9 px-3 rounded-full text-sm cursor-pointer transition-colors duration-200 hover:bg-[#f3f3f3]"
      style={{ color: C.text2 }}
      aria-label={lang === 'en' ? 'বাংলায় দেখুন' : 'View in English'}
    >
      <Languages className="w-4 h-4" strokeWidth={1.5} aria-hidden />
      {lang === 'en' ? 'বাংলা' : 'English'}
    </button>
  );
}

function Header() {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, 'change', (v) => setScrolled(v > 8));
  const active = useActiveSection();

  return (
    <header
      className="sticky top-0 z-40 transition-[box-shadow,background-color] duration-200"
      style={{
        background: scrolled ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0)',
        backdropFilter: scrolled ? 'blur(10px)' : undefined,
        WebkitBackdropFilter: scrolled ? 'blur(10px)' : undefined,
        boxShadow: scrolled ? `0 1px 0 ${C.line}` : 'none',
      }}
    >
      <div className="mx-auto max-w-7xl px-6 h-16 flex items-center gap-6">
        <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="PeopleNIT SMS">
          <LogoMark className="w-8 h-8" />
          <span className="text-[18px] font-semibold tracking-[-0.01em]" style={{ color: C.text, fontFamily: FONT_HEAD }}>PeopleNIT SMS</span>
        </Link>
        <nav className="hidden lg:flex items-center gap-1 text-sm" aria-label={t('Main')}>
          {NAV.map((n) => {
            const on = active === n.href;
            return (
              <a
                key={n.href}
                href={n.href}
                aria-current={on ? 'true' : undefined}
                className="relative h-9 px-3.5 inline-flex items-center rounded-full transition-colors duration-200 hover:text-[#0a0a0a]"
                style={{ color: on ? C.text : C.text2 }}
              >
                {on && <motion.span layoutId="lp-nav" className="absolute inset-0 rounded-full" style={{ background: '#f3f3f3' }} transition={{ duration: 0.25, ease: EASE }} />}
                <span className="relative">{t(n.label)}</span>
              </a>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <LangSwitch />
          <Link to="/login" className="hidden sm:inline-flex h-9 px-3.5 items-center rounded-full text-sm transition-colors duration-200 hover:bg-[#f3f3f3]" style={{ color: C.text }}>
            {t('Sign in')}
          </Link>
          <span className="hidden sm:inline-flex ml-2">
            <PrimaryButton to="/request-demo" size="md">{t('Book a demo')}</PrimaryButton>
          </span>
          <button
            type="button"
            className="lg:hidden h-11 w-11 inline-flex items-center justify-center rounded-lg cursor-pointer"
            style={{ color: C.text }}
            aria-label={menuOpen ? t('Close menu') : t('Open menu')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="lg:hidden px-6 pb-5 flex flex-col gap-1"
            style={{ background: C.page, borderTop: `1px solid ${C.line}` }}
          >
            {NAV.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} className="h-11 flex items-center text-[15px]" style={{ color: C.text2 }}>
                {t(n.label)}
              </a>
            ))}
            <Link to="/login" className="h-11 flex items-center text-[15px]" style={{ color: C.text }}>{t('Sign in')}</Link>
            <div className="pt-2"><PrimaryButton to="/request-demo" size="md">{t('Book a demo')}</PrimaryButton></div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function Footer() {
  const t = useT();
  const cols = [
    { title: 'Product', links: [{ label: 'Features', href: '#features' }, { label: 'Fees', href: '#finance' }, { label: 'AI', href: '#ai' }, { label: 'Admissions', href: '#crm' }, { label: 'Website', href: '#website' }, { label: 'Chat and communication', href: '#chat' }, { label: 'Madrasa', href: '#madrasa' }, { label: 'All modules', href: '#modules' }] },
    { title: 'Get started', links: [{ label: 'Start free trial', to: '/signup?plan=trial' }, { label: 'Book a demo', to: '/request-demo' }, { label: 'Sign in', to: '/login' }, { label: 'FAQ', href: '#faq' }] },
    { title: 'Legal', links: [{ label: 'Terms', to: '/terms' }, { label: 'Privacy', to: '/privacy' }, { label: 'Refunds', to: '/refund' }] },
  ];
  return (
    <footer style={{ borderTop: `1px solid ${C.line}` }}>
      <div className="mx-auto max-w-7xl px-6 py-16 grid md:grid-cols-[1.5fr_1fr_1fr_1fr] gap-10">
        <div>
          <div className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="text-[17px] font-semibold" style={{ color: C.text, fontFamily: FONT_HEAD }}>PeopleNIT SMS</span>
          </div>
          <p className="mt-4 text-sm leading-[1.65] max-w-xs" style={{ color: C.text2 }}>
            {t('School and madrasa management for Bangladesh, in Bangla and English.')}
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-sm font-medium" style={{ color: C.text }}>{t(c.title)}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map((l) => (
                <li key={l.label}>
                  {'to' in l && l.to ? (
                    <Link to={l.to} className="transition-colors duration-150 hover:text-[#0a0a0a]" style={{ color: C.text2 }}>{t(l.label)}</Link>
                  ) : (
                    <a href={(l as { href: string }).href} className="transition-colors duration-150 hover:text-[#0a0a0a]" style={{ color: C.text2 }}>{t(l.label)}</a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto max-w-7xl px-6 py-6 text-xs" style={{ color: C.muted, borderTop: `1px solid ${C.line}` }}>
        © {new Date().getFullYear()} PeopleNIT SMS
      </div>
    </footer>
  );
}

export default function Landing() {
  const t = useT();
  // Smooth in-page jumps for the header links (the dashboard keeps the default).
  React.useEffect(() => {
    const el = document.documentElement;
    const prev = el.style.scrollBehavior;
    el.style.scrollBehavior = 'smooth';
    return () => {
      el.style.scrollBehavior = prev;
    };
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <LightboxProvider>
      <div className="min-h-dvh scroll-smooth antialiased" style={{ background: C.page, color: C.text, fontFamily: FONT_BODY }}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-white">
          {t('Skip to content')}
        </a>
        <ScrollProgress />
        <Header />
        <main id="main">
          <Hero />
          <SchoolShowcase />
          <FinanceSection />
          <AiSection />
          <PlatformShowcase />
          <ParentsAndMadrasa />
          <GetStarted />
          <AllModules />
          <Pricing />
          <Faq />
          <ClosingCta />
        </main>
        <Footer />
      </div>
      </LightboxProvider>
    </MotionConfig>
  );
}
