import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight, Maximize2, X } from 'lucide-react';
import { useLocaleStore, useT } from '@/i18n';
import { bn as BN } from '@/i18n/bn';

/**
 * Front page design system (v6, black-and-red rebrand, FairLaunch-style).
 * White and soft-grey surfaces, ink text and ink pill buttons. Red (#e5241d)
 * is rare: the logo, the main call to action, a few markers. Clash Display
 * for headings, General Sans for text, Anek Bangla / Hind Siliguri for Bangla.
 * Real app screenshots (2x, from the local showcase school).
 */
export const C = {
  page: '#ffffff',
  alt: '#f3f3f3',
  text: '#0a0a0a',
  text2: '#5c5c5c',
  muted: '#8a8a8a',
  line: '#e8e8e8',
  button: '#0a0a0a',
  buttonHover: '#262626',
  brand: '#e5241d',
  brandHover: '#d11f18',
  accent: '#e5241d',
  accentSoft: '#f3f3f3',
  accentInk: '#0a0a0a',
  ok: '#15803d',
  dark: '#0a0a0a',
  darkCard: '#161616',
  darkLine: 'rgba(255,255,255,0.08)',
  darkText: '#fafafa',
  darkText2: '#a3a3a3',
};

export const EASE = [0.22, 1, 0.36, 1] as const;

export const FONT_HEAD = "'Clash Display', 'Anek Bangla', 'Hind Siliguri', system-ui, sans-serif";
export const FONT_BODY = "'General Sans', 'Hind Siliguri', system-ui, sans-serif";
/** Kept for old call sites; the front page no longer uses a mono face. */
export const FONT_MONO = FONT_BODY;

// Load the front-page fonts as soon as this chunk loads. Clash Display and
// General Sans come from Fontshare (free licence); Bangla from Google, which
// only serves the Bangla files when Bangla characters are on the page.
if (typeof document !== 'undefined' && !document.getElementById('landing-fonts')) {
  const pre = document.createElement('link');
  pre.rel = 'preconnect';
  pre.href = 'https://fonts.gstatic.com';
  pre.crossOrigin = '';
  document.head.appendChild(pre);
  const l = document.createElement('link');
  l.id = 'landing-fonts';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@500;600;700&family=Hind+Siliguri:wght@400;500;600&display=swap';
  document.head.appendChild(l);
  const fs = document.createElement('link');
  fs.rel = 'stylesheet';
  fs.href = 'https://api.fontshare.com/v2/css?f[]=clash-display@500,600&f[]=general-sans@400,500,600&display=swap';
  document.head.appendChild(fs);
}

export function useBn() {
  return useLocaleStore((s) => s.lang) === 'bn';
}

/** Heading styles; Bangla never gets negative tracking (it breaks conjuncts). */
export function useType() {
  const bn = useBn();
  return {
    bn,
    h1: { fontFamily: FONT_HEAD, fontWeight: 600, letterSpacing: bn ? 0 : '-0.015em', wordSpacing: bn ? undefined : '0.1em', lineHeight: bn ? 1.25 : 1 } as React.CSSProperties,
    h2: { fontFamily: FONT_HEAD, fontWeight: 600, letterSpacing: bn ? 0 : '-0.01em', wordSpacing: bn ? undefined : '0.08em', lineHeight: bn ? 1.3 : 1.05 } as React.CSSProperties,
    h3: { fontFamily: FONT_HEAD, fontWeight: 500, letterSpacing: bn ? 0 : '-0.005em', wordSpacing: bn ? undefined : '0.05em', lineHeight: bn ? 1.4 : 1.25 } as React.CSSProperties,
    eyebrow: { fontFamily: FONT_BODY, fontSize: 14, fontWeight: 500 } as React.CSSProperties,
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

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a0a0a]';
const PRESS =
  'transition-[background-color,border-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:active:scale-100';

/**
 * Round chip with an arrow, used inside pill buttons. On hover of the parent
 * `group` the arrow slides 3px and the chip inverts.
 */
export const ArrowChip: React.FC<{ tone?: 'ink' | 'brand' | 'light' }> = ({ tone = 'ink' }) => (
  <span
    aria-hidden
    className={`inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors duration-200 ${
      tone === 'light' ? 'bg-[#0a0a0a] text-white group-hover:bg-white group-hover:text-[#0a0a0a]' : 'bg-white/15 text-white group-hover:bg-white group-hover:text-[#0a0a0a]'
    }`}
  >
    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-[3px] motion-reduce:group-hover:translate-x-0" strokeWidth={2} />
  </span>
);

export const PrimaryButton: React.FC<{ to: string; children: React.ReactNode; size?: 'md' | 'lg'; tone?: 'ink' | 'brand'; withArrow?: boolean }> = ({
  to,
  children,
  size = 'lg',
  tone = 'ink',
  withArrow,
}) => (
  <Link
    to={to}
    className={`group inline-flex items-center justify-center gap-3 rounded-full font-medium text-white ${PRESS} ${FOCUS} ${
      tone === 'brand' ? 'bg-[#e5241d] hover:bg-[#d11f18]' : 'bg-[#0a0a0a] hover:bg-[#262626]'
    } ${size === 'lg' ? (withArrow ? 'h-12 pl-6 pr-2 text-[15px]' : 'h-12 px-6 text-[15px]') : withArrow ? 'h-10 pl-4 pr-1 text-sm' : 'h-10 px-5 text-sm'}`}
  >
    {children}
    {withArrow && <ArrowChip tone={tone} />}
  </Link>
);

export const SecondaryButton: React.FC<{ to: string; children: React.ReactNode; dark?: boolean; size?: 'md' | 'lg' }> = ({ to, children, dark, size = 'lg' }) => (
  <Link
    to={to}
    className={`inline-flex items-center justify-center rounded-full font-medium ${PRESS} ${FOCUS} ${
      size === 'lg' ? 'h-12 px-6 text-[15px]' : 'h-10 px-5 text-sm'
    } ${
      dark
        ? 'text-white border border-white/20 hover:border-white/60 hover:bg-white/10'
        : 'text-[#0a0a0a] bg-white border border-[#e0e0e0] hover:border-[#0a0a0a] hover:bg-[#f6f6f6]'
    }`}
  >
    {children}
  </Link>
);

/**
 * Section label, the page's signature: a small red dot, then English and
 * Bangla side by side in both language modes ("Attendance · হাজিরা").
 * Pass the English text.
 */
export const Eyebrow: React.FC<{ label: string; dark?: boolean; center?: boolean }> = ({ label, dark, center }) => {
  const bnText = BN[label];
  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-[14px] font-medium ${center ? 'justify-center text-center' : ''}`} style={{ fontFamily: FONT_BODY, color: dark ? C.darkText2 : C.text2 }}>
      <span aria-hidden className="w-1.5 h-1.5 rounded-full" style={{ background: C.brand }} />
      <span>{label}</span>
      {bnText && bnText !== label && (
        <>
          <span aria-hidden style={{ color: dark ? '#525252' : '#d4d4d4' }}>·</span>
          <span lang="bn" style={{ fontFamily: "'Hind Siliguri', 'Anek Bangla', sans-serif", color: dark ? C.darkText2 : C.muted }}>{bnText}</span>
        </>
      )}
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
      {eyebrow && <Eyebrow dark={dark} label={eyebrow} center={center} />}
      <h2 className="mt-4 text-[34px] md:text-[56px] max-w-[18ch]" style={{ ...ty.h2, color: dark ? C.darkText : C.text }}>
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
  students: [1800, 1312],
  'fees-overview': [1800, 1099],
  'site-builder': [1800, 1312],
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
    className={`rounded-[24px] p-1.5 ${className}`}
    style={{
      background: dark ? 'rgba(255,255,255,0.06)' : '#ffffff',
      border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : C.line}`,
      boxShadow: dark
        ? '0 30px 80px -20px rgba(0,0,0,0.6)'
        : '0 1px 2px rgba(10,10,10,0.04), 0 24px 48px -16px rgba(10,10,10,0.16)',
    }}
  >
    <div className="rounded-[18px] overflow-hidden" style={{ border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(10,10,10,0.06)'}` }}>
      {children}
    </div>
  </div>
);

/** A plain phone: dark 2px bezel, rounded, no notch drawing. */
export const Phone: React.FC<{ name: string; alt: string; className?: string }> = ({ name, alt, className = 'w-[240px]' }) => (
  <div
    className={`${className} rounded-[40px] p-[7px] bg-[#0a0a0a]`}
    style={{ boxShadow: '0 0 0 1px rgba(10,10,10,0.1), 0 30px 60px -20px rgba(10,10,10,0.35)' }}
  >
    <div className="rounded-[33px] overflow-hidden bg-white">
      <Shot name={name} alt={alt} />
    </div>
  </div>
);

// ── Motion helpers ──────────────────────────────────────────────────────────

/** True on lg screens (1024px+); scroll-pinned layouts only run there. */
export function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return on;
}

/** Scroll-linked effects are switched off for visitors who ask for less motion. */
export function useCalm() {
  return useReducedMotion() ?? false;
}

/** Counts up to a real number once, when it scrolls into view. */
export const Counter: React.FC<{ to: number; className?: string; style?: React.CSSProperties }> = ({ to, className, style }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: '-40px' });
  const calm = useCalm();
  const bn = useBn();
  const [n, setN] = useState(calm ? to : 0);
  useEffect(() => {
    if (!seen || calm) return;
    const c = animate(0, to, { duration: 1.2, ease: EASE, onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [seen, calm, to]);
  const text = bn ? n.toLocaleString('bn-BD') : String(n);
  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: 'tabular-nums', ...style }}>
      {text}
    </span>
  );
};

// ── Lightbox: click a screenshot to see it full size ────────────────────────

type Zoom = { name: string; alt: string } | null;
const ZoomCtx = createContext<(z: Zoom) => void>(() => {});

export const LightboxProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const t = useT();
  const [z, setZ] = useState<Zoom>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!z) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZ(null);
    window.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [z]);
  return (
    <ZoomCtx.Provider value={setZ}>
      {children}
      <AnimatePresence>
        {z && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={z.alt}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 md:p-10"
            style={{ background: 'rgba(10,10,10,0.72)', backdropFilter: 'blur(6px)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            onClick={() => setZ(null)}
          >
            <motion.div
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0, transition: { duration: 0.3, ease: EASE } }}
              exit={{ scale: 0.97, transition: { duration: 0.15 } }}
              className="relative max-w-[1400px] w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="rounded-2xl overflow-hidden bg-white shadow-2xl max-h-[86vh] overflow-y-auto">
                <Shot name={z.name} alt={z.alt} eager />
              </div>
              <p className="mt-3 text-center text-sm text-white/80">{z.alt}</p>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setZ(null)}
                aria-label={t('Close')}
                className="absolute -top-3 -right-3 md:-top-4 md:-right-4 w-11 h-11 rounded-full bg-white flex items-center justify-center cursor-pointer shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0a0a0a]"
                style={{ color: C.text }}
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ZoomCtx.Provider>
  );
};

/** A framed screenshot that opens full size on click (keyboard too). */
export const ZoomShot: React.FC<{ name: string; alt: string; dark?: boolean; eager?: boolean; className?: string; fit?: boolean }> = ({
  name,
  alt,
  dark,
  eager,
  className,
  fit,
}) => {
  const open = useContext(ZoomCtx);
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => open({ name, alt })}
      className={`group/zoom relative block w-full text-left cursor-zoom-in rounded-[24px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0a0a0a] ${className ?? ''}`}
      aria-label={`${t('View full size')}: ${alt}`}
    >
      <Frame dark={dark}>
        {fit ? (
          <div className="aspect-[1800/1312] flex items-start justify-center" style={{ background: '#fafafa' }}>
            <Shot name={name} alt={alt} eager={eager} className="block w-full h-full object-contain object-top" />
          </div>
        ) : (
          <Shot name={name} alt={alt} eager={eager} />
        )}
      </Frame>
      <span
        aria-hidden
        className="absolute right-4 top-4 h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium opacity-0 translate-y-1 group-hover/zoom:opacity-100 group-hover/zoom:translate-y-0 group-focus-visible/zoom:opacity-100 transition-[opacity,transform] duration-200"
        style={{ background: 'rgba(10,10,10,0.78)', color: '#fff' }}
      >
        <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} /> {t('View full size')}
      </span>
    </button>
  );
};
