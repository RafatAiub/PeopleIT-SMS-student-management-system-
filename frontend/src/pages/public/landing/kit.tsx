import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLocaleStore } from '@/i18n';

/**
 * Front page design system (v4, from the product-design-engineer review).
 * Clean white SaaS surfaces, one dark section (AI), brand orange only for
 * buttons (#c2550a, white text), small labels and dots. #f57722 never
 * carries text. Geist for English, Anek Bangla / Hind Siliguri for Bangla.
 * Real app screenshots (2x, from the local showcase school) in a light frame.
 */
export const C = {
  page: '#ffffff',
  alt: '#fafaf9',
  text: '#0c0a09',
  text2: '#57534e',
  muted: '#78716c',
  line: '#e7e5e4',
  button: '#c2550a',
  buttonHover: '#a8480a',
  accent: '#f57722',
  accentSoft: '#fff4ec',
  accentInk: '#9a3f06',
  ok: '#15803d',
  dark: '#0c0a09',
  darkCard: '#1c1917',
  darkLine: 'rgba(255,255,255,0.08)',
  darkText: '#fafaf9',
  darkText2: '#a8a29e',
};

export const EASE = [0.22, 1, 0.36, 1] as const;

export const FONT_HEAD = "'Geist', 'Anek Bangla', 'Hind Siliguri', system-ui, sans-serif";
export const FONT_BODY = "'Geist', 'Hind Siliguri', system-ui, sans-serif";
export const FONT_MONO = "'Geist Mono', ui-monospace, 'Anek Bangla', monospace";

// Load the front-page fonts as soon as this chunk loads (the signed-in app
// keeps its own fonts). Google only serves the Bangla files when Bangla
// characters are on the page.
if (typeof document !== 'undefined' && !document.getElementById('landing-fonts')) {
  const pre = document.createElement('link');
  pre.rel = 'preconnect';
  pre.href = 'https://fonts.gstatic.com';
  pre.crossOrigin = '';
  document.head.appendChild(pre);
  const l = document.createElement('link');
  l.id = 'landing-fonts';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@500&family=Anek+Bangla:wght@500;600;700&family=Hind+Siliguri:wght@400;500;600&display=swap';
  document.head.appendChild(l);
}

export function useBn() {
  return useLocaleStore((s) => s.lang) === 'bn';
}

/** Heading styles; Bangla never gets negative tracking (it breaks conjuncts). */
export function useType() {
  const bn = useBn();
  return {
    bn,
    h1: { fontFamily: FONT_HEAD, fontWeight: 600, letterSpacing: bn ? 0 : '-0.035em', lineHeight: bn ? 1.25 : 1.04 } as React.CSSProperties,
    h2: { fontFamily: FONT_HEAD, fontWeight: 600, letterSpacing: bn ? 0 : '-0.03em', lineHeight: bn ? 1.3 : 1.1 } as React.CSSProperties,
    h3: { fontFamily: FONT_HEAD, fontWeight: 600, letterSpacing: bn ? 0 : '-0.01em', lineHeight: bn ? 1.4 : 1.3 } as React.CSSProperties,
    eyebrow: (bn
      ? { fontFamily: FONT_HEAD, fontSize: 14, fontWeight: 600 }
      : { fontFamily: FONT_MONO, fontSize: 12, fontWeight: 500, letterSpacing: '0.1em', textTransform: 'uppercase' }) as React.CSSProperties,
    lead: { fontFamily: FONT_BODY, lineHeight: bn ? 1.75 : 1.55 } as React.CSSProperties,
    body: { fontFamily: FONT_BODY, lineHeight: bn ? 1.75 : 1.6 } as React.CSSProperties,
  };
}

/** Fade and rise into view once (short, played once). */
export const Reveal: React.FC<{ children: React.ReactNode; delay?: number; className?: string }> = ({ children, delay = 0, className }) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: 12 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-60px' }}
    transition={{ duration: 0.5, ease: EASE, delay }}
  >
    {children}
  </motion.div>
);

export const PrimaryButton: React.FC<{ to: string; children: React.ReactNode; size?: 'md' | 'lg' }> = ({ to, children, size = 'lg' }) => (
  <Link
    to={to}
    className={`group inline-flex items-center justify-center gap-2 rounded-lg font-medium text-white bg-[#c2550a] hover:bg-[#a8480a] transition-colors duration-150 shadow-[0_1px_2px_rgba(12,10,9,0.12),inset_0_1px_0_rgba(255,255,255,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c2550a] ${
      size === 'lg' ? 'h-12 px-6 text-[15px]' : 'h-9 px-4 text-sm'
    }`}
  >
    {children}
  </Link>
);

export const SecondaryButton: React.FC<{ to: string; children: React.ReactNode; dark?: boolean }> = ({ to, children, dark }) => (
  <Link
    to={to}
    className={`inline-flex items-center justify-center h-12 px-6 rounded-lg text-[15px] font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c2550a] ${
      dark ? 'text-white border border-white/20 hover:bg-white/10' : 'text-[#0c0a09] bg-white border border-[#e7e5e4] hover:bg-[#fafaf9] shadow-[0_1px_2px_rgba(12,10,9,0.06)]'
    }`}
  >
    {children}
  </Link>
);

export const Eyebrow: React.FC<{ children: React.ReactNode; dark?: boolean }> = ({ children, dark }) => {
  const ty = useType();
  return (
    <p style={{ ...ty.eyebrow, color: dark ? '#fdba74' : C.button }} className="flex items-center gap-2">
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: C.accent }} aria-hidden />
      {children}
    </p>
  );
};

export const SectionHead: React.FC<{ eyebrow?: string; title: string; body?: string; center?: boolean; dark?: boolean }> = ({
  eyebrow,
  title,
  body,
  center,
  dark,
}) => {
  const ty = useType();
  return (
    <Reveal className={center ? 'text-center mx-auto max-w-3xl flex flex-col items-center' : 'max-w-2xl'}>
      {eyebrow && <Eyebrow dark={dark}>{eyebrow}</Eyebrow>}
      <h2 className="mt-4 text-[30px] md:text-[44px] max-w-[20ch]" style={{ ...ty.h2, color: dark ? C.darkText : C.text }}>
        {title}
      </h2>
      {body && (
        <p className="mt-5 text-[17px] md:text-[19px] max-w-[60ch]" style={{ ...ty.lead, color: dark ? C.darkText2 : C.text2 }}>
          {body}
        </p>
      )}
    </Reveal>
  );
};

// ── Screenshots ─────────────────────────────────────────────────────────────

/** Pixel sizes of public/landing/*.webp (prevents layout shift). */
const SIZES: Record<string, [number, number]> = {
  'ai-risk': [1800, 1312],
  analytics: [1800, 1312],
  chat: [1800, 1092],
  'crm-board': [1800, 1174],
  'dash-payments': [732, 752],
  'hero-dashboard': [2400, 1500],
  'phone-fees': [780, 1688],
  'phone-portal': [780, 1688],
  'phone-today': [780, 1688],
  'site-home': [1800, 975],
  'tile-attendance': [1600, 977],
  'tile-hifz': [1300, 948],
  'tile-result': [1300, 646],
  'tile-trxid': [1400, 1020],
};
/** Screens that also have a Bangla capture (others are shown in English). */
const HAS_BN = new Set(['hero-dashboard', 'dash-payments', 'tile-hifz', 'ai-risk', 'analytics', 'phone-today', 'phone-portal', 'phone-fees']);

/**
 * A real screenshot of the app (local showcase school, phone numbers masked),
 * in Bangla when the visitor reads Bangla and a Bangla capture exists.
 */
export const Shot: React.FC<{ name: string; alt: string; eager?: boolean; className?: string; style?: React.CSSProperties }> = ({
  name,
  alt,
  eager,
  className = 'block w-full h-auto',
  style,
}) => {
  const bn = useBn();
  const [w, h] = SIZES[name] ?? [1600, 1000];
  const file = bn && HAS_BN.has(name) ? `${name}-bn` : name;
  return (
    <img
      src={`/landing/${file}.webp`}
      alt={alt}
      width={w}
      height={h}
      loading={eager ? 'eager' : 'lazy'}
      // fetchpriority is valid HTML; React 18 passes it through in lower case.
      {...(eager ? { fetchpriority: 'high' } : {})}
      decoding="async"
      className={className}
      style={style}
      draggable={false}
    />
  );
};

/** Light glass frame around a screenshot (no fake title bar). */
export const Frame: React.FC<{ children: React.ReactNode; className?: string; dark?: boolean }> = ({ children, className = '', dark }) => (
  <div
    className={`rounded-[20px] p-1.5 ${className}`}
    style={{
      background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.65)',
      border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : C.line}`,
      boxShadow: dark
        ? '0 30px 80px -20px rgba(0,0,0,0.6)'
        : '0 0 0 1px rgba(12,10,9,0.03), 0 24px 48px -12px rgba(12,10,9,0.18), 0 60px 120px -40px rgba(194,85,10,0.18)',
      backdropFilter: 'blur(8px)',
    }}
  >
    <div className="rounded-[14px] overflow-hidden" style={{ border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(12,10,9,0.06)'}` }}>
      {children}
    </div>
  </div>
);

/** A plain phone: dark 2px bezel, rounded, no notch drawing. */
export const Phone: React.FC<{ name: string; alt: string; className?: string }> = ({ name, alt, className = 'w-[240px]' }) => (
  <div
    className={`${className} rounded-[40px] p-[7px] bg-[#0c0a09]`}
    style={{ boxShadow: '0 0 0 1px rgba(12,10,9,0.1), 0 30px 60px -20px rgba(12,10,9,0.35)' }}
  >
    <div className="rounded-[33px] overflow-hidden bg-white">
      <Shot name={name} alt={alt} />
    </div>
  </div>
);
