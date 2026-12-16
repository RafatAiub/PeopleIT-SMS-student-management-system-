import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion, useMotionValueEvent, useScroll, useSpring } from 'framer-motion';
import { Languages, Menu, X } from 'lucide-react';
import { LogoMark } from '../../components/common/LogoMark';
import { useLocaleStore, useT } from '@/i18n';
import { C, EASE, PrimaryButton, useDisplayFont } from './landing/kit';
import { Hero } from './landing/Hero';
import { FeatureTabs } from './landing/FeatureTabs';
import { ClosingCta, Faq, HowItWorks, LocalStrip, MadrasaMode, ParentPortal, Roles, SchoolDay } from './landing/Sections';
import { AiSection, AllModules, CommsSection, CrmSection, WebsiteSection } from './landing/Platform';

/**
 * Public front page (logged-out visitors at "/").
 * Direction: a Bangladeshi school office — ruled register paper and the
 * receipt book. Warm paper neutrals, brand orange as the one accent,
 * Instrument Serif for headlines. Facts only: every feature shown exists.
 * Motion respects the visitor's reduced-motion setting (MotionConfig).
 */

const NAV = [
  { href: '#features', label: 'Features' },
  { href: '#ai', label: 'AI' },
  { href: '#crm', label: 'Admissions' },
  { href: '#website', label: 'Website' },
  { href: '#madrasa', label: 'Madrasa' },
  { href: '#modules', label: 'All modules' },
];

function LangSwitch() {
  const { lang, setLang } = useLocaleStore();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
      className="inline-flex items-center gap-2 h-9 px-3 rounded-lg text-sm cursor-pointer transition-colors duration-150 hover:bg-[#efe9df]"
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
  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 40, mass: 0.3 });
  useMotionValueEvent(scrollY, 'change', (v) => setScrolled(v > 8));

  return (
    <header
      className="sticky top-0 z-40 transition-[box-shadow,background-color] duration-200"
      style={{
        background: scrolled ? 'rgba(247,244,238,0.88)' : 'rgba(247,244,238,0)',
        backdropFilter: scrolled ? 'blur(10px)' : undefined,
        WebkitBackdropFilter: scrolled ? 'blur(10px)' : undefined,
        boxShadow: scrolled ? `0 1px 0 ${C.line}` : 'none',
      }}
    >
      <div className="mx-auto max-w-6xl px-6 h-16 flex items-center gap-6">
        <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="PeopleNIT SMS">
          <LogoMark className="w-8 h-8" />
          <span className="text-[17px] font-semibold" style={{ color: C.text }}>PeopleNIT SMS</span>
        </Link>
        <nav className="hidden lg:flex items-center gap-1 text-sm" aria-label={t('Main')}>
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="h-9 px-3 inline-flex items-center rounded-lg transition-colors duration-150 hover:bg-[#efe9df]" style={{ color: C.text2 }}>
              {t(n.label)}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <LangSwitch />
          <Link to="/login" className="hidden sm:inline-flex h-9 px-3 items-center rounded-lg text-sm transition-colors duration-150 hover:bg-[#efe9df]" style={{ color: C.text }}>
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
      {/* Reading progress */}
      <motion.div aria-hidden className="absolute left-0 right-0 bottom-0 h-[2px] origin-left" style={{ scaleX: progress, background: C.accent }} />
    </header>
  );
}

function Footer() {
  const t = useT();
  const cols = [
    { title: 'Product', links: [{ label: 'Features', href: '#features' }, { label: 'AI', href: '#ai' }, { label: 'Admissions', href: '#crm' }, { label: 'Website', href: '#website' }, { label: 'Chat and communication', href: '#chat' }, { label: 'Madrasa', href: '#madrasa' }, { label: 'All modules', href: '#modules' }] },
    { title: 'Get started', links: [{ label: 'Book a demo', to: '/request-demo' }, { label: 'Sign in', to: '/login' }, { label: 'FAQ', href: '#faq' }] },
    { title: 'Legal', links: [{ label: 'Terms', to: '/terms' }, { label: 'Privacy', to: '/privacy' }, { label: 'Refunds', to: '/refund' }] },
  ];
  return (
    <footer style={{ borderTop: `1px solid ${C.line}` }}>
      <div className="mx-auto max-w-6xl px-6 py-16 grid md:grid-cols-[1.5fr_1fr_1fr_1fr] gap-10">
        <div>
          <div className="flex items-center gap-2">
            <LogoMark className="w-7 h-7" />
            <span className="text-[16px] font-semibold" style={{ color: C.text }}>PeopleNIT SMS</span>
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
                    <Link to={l.to} className="transition-colors duration-150 hover:text-[#1f1b16]" style={{ color: C.text2 }}>{t(l.label)}</Link>
                  ) : (
                    <a href={(l as { href: string }).href} className="transition-colors duration-150 hover:text-[#1f1b16]" style={{ color: C.text2 }}>{t(l.label)}</a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto max-w-6xl px-6 py-6 text-xs" style={{ color: C.muted, borderTop: `1px solid ${C.line}` }}>
        © {new Date().getFullYear()} PeopleNIT SMS
      </div>
    </footer>
  );
}

export default function Landing() {
  const t = useT();
  useDisplayFont();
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
      <div className="min-h-dvh scroll-smooth" style={{ background: C.page, color: C.text }}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-white">
          {t('Skip to content')}
        </a>
        <Header />
        <main id="main">
          <Hero />
          <LocalStrip />
          <FeatureTabs />
          <AiSection />
          <SchoolDay />
          <CrmSection />
          <WebsiteSection />
          <CommsSection />
          <ParentPortal />
          <MadrasaMode />
          <AllModules />
          <Roles />
          <HowItWorks />
          <Faq />
          <ClosingCta />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}
