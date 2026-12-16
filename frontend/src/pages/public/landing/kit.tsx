import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';

/**
 * Shared look and motion for the public front page.
 * World: a Bangladeshi school office (ruled register paper, receipt books).
 * Warm paper neutrals, brand orange as the one accent (never under white
 * text — buttons use #c2550a), ink-dark band for the closing call.
 */
export const C = {
  page: '#f7f4ee',
  card: '#fdfbf7',
  raised: '#efe9df',
  text: '#1f1b16',
  text2: '#5e554a',
  muted: '#7b7266',
  line: 'rgba(31,27,22,0.09)',
  accent: '#f57722',
  accentSoft: '#fde4d1',
  accentInk: '#7a3606',
  button: '#c2550a',
  buttonHover: '#a8480a',
  ok: '#16a34a',
  okSoft: '#dcfce7',
  bad: '#dc2626',
  ink: '#1c1915',
};

export const EASE = [0.22, 1, 0.36, 1] as const;
export const SERIF = "'Instrument Serif', 'Hind Siliguri', Georgia, serif";

/** Loads the display serif once (headlines only). */
export function useDisplayFont() {
  useEffect(() => {
    const id = 'landing-display-font';
    if (document.getElementById(id)) return;
    const l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap';
    document.head.appendChild(l);
  }, []);
}

export const Tick: React.FC<{ className?: string; color?: string; draw?: boolean; delay?: number }> = ({
  className = 'w-4 h-4',
  color = C.ok,
  draw = false,
  delay = 0,
}) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden fill="none">
    <motion.path
      d="M3.5 8.5l3 3 6-7"
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={draw ? { pathLength: 0 } : false}
      animate={draw ? { pathLength: 1 } : undefined}
      transition={{ duration: 0.35, ease: EASE, delay }}
    />
  </svg>
);

/** Fade and rise into view once. */
export const Reveal: React.FC<{ children: React.ReactNode; delay?: number; className?: string; y?: number }> = ({
  children,
  delay = 0,
  className,
  y = 16,
}) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-80px' }}
    transition={{ duration: 0.6, ease: EASE, delay }}
  >
    {children}
  </motion.div>
);

/** Counts up to `to` when scrolled into view. */
export const CountUp: React.FC<{ to: number; prefix?: string; suffix?: string; className?: string; duration?: number }> = ({
  to,
  prefix = '',
  suffix = '',
  className,
  duration = 1.4,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  useEffect(() => {
    if (!inView || reduce) {
      if (reduce) setV(to);
      return;
    }
    const c = animate(0, to, { duration, ease: EASE, onUpdate: (n) => setV(Math.round(n)) });
    return () => c.stop();
  }, [inView, reduce, to, duration]);
  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {prefix}
      {v.toLocaleString('en-US')}
      {suffix}
    </span>
  );
};

export const PrimaryButton: React.FC<{ to: string; children: React.ReactNode; size?: 'md' | 'lg'; tone?: 'brand' | 'bright' }> = ({
  to,
  children,
  size = 'lg',
  tone = 'brand',
}) => {
  // "bright" = brand orange with ink text, for the dark closing band.
  const bg = tone === 'bright' ? C.accent : C.button;
  const hover = tone === 'bright' ? '#ff8a3d' : C.buttonHover;
  return (
    <motion.span whileTap={{ scale: 0.97 }} className="inline-flex">
      <Link
        to={to}
        className={`group inline-flex items-center gap-2 rounded-[10px] font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
          size === 'lg' ? 'h-12 px-5 text-[15px]' : 'h-9 px-4 text-sm'
        }`}
        style={{ background: bg, color: tone === 'bright' ? C.ink : '#fff', outlineColor: C.button }}
        onMouseEnter={(e) => (e.currentTarget.style.background = hover)}
        onMouseLeave={(e) => (e.currentTarget.style.background = bg)}
      >
        {children}
      </Link>
    </motion.span>
  );
};

export const SectionTitle: React.FC<{ eyebrow?: string; title: string; body?: string; center?: boolean; dark?: boolean }> = ({
  eyebrow,
  title,
  body,
  center,
  dark,
}) => (
  <Reveal className={center ? 'text-center mx-auto max-w-2xl' : 'max-w-2xl'}>
    {eyebrow && (
      <p className="text-sm font-medium" style={{ color: dark ? '#ffb27d' : C.button }}>
        {eyebrow}
      </p>
    )}
    <h2
      className="mt-3 text-[40px] md:text-[52px] leading-[1.04]"
      style={{ fontFamily: SERIF, color: dark ? '#f7f4ee' : C.text, letterSpacing: '-0.01em' }}
    >
      {title}
    </h2>
    {body && (
      <p className="mt-4 text-[17px] leading-[1.65]" style={{ color: dark ? '#cfc6b8' : C.text2 }}>
        {body}
      </p>
    )}
  </Reveal>
);

/** A thin app-window frame around previews. */
export const Window: React.FC<{ children: React.ReactNode; title?: string; className?: string }> = ({ children, title, className = '' }) => (
  <div
    className={`rounded-2xl overflow-hidden ${className}`}
    style={{ background: C.card, border: `1px solid ${C.line}`, boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 24px 64px -24px rgba(31,27,22,0.28)' }}
  >
    <div className="h-10 px-4 flex items-center gap-2" style={{ background: C.raised, borderBottom: `1px solid ${C.line}` }}>
      <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#d9cfc0' }} />
      <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#d9cfc0' }} />
      <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#d9cfc0' }} />
      {title && (
        <span className="ml-3 text-xs font-mono truncate" style={{ color: C.muted }}>
          {title}
        </span>
      )}
    </div>
    {children}
  </div>
);

/**
 * A real screenshot of the app (taken from the local showcase school, phone
 * numbers masked). Files live in public/landing/, 1520×654 WebP.
 */
export const Shot: React.FC<{ src: string; alt: string; eager?: boolean }> = ({ src, alt, eager }) => (
  <img
    src={`/landing/${src}.webp`}
    alt={alt}
    width={1520}
    height={654}
    loading={eager ? 'eager' : 'lazy'}
    decoding="async"
    className="block w-full h-auto"
  />
);
