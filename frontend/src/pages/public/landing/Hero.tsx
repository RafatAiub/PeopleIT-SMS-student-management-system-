import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Banknote, Languages, MessageSquareText, ShieldAlert, Smartphone, UserCheck } from 'lucide-react';
import { useT } from '@/i18n';
import { C, Counter, EASE, Eyebrow, Frame, Phone, PrimaryButton, SecondaryButton, Shot, useCalm, useType } from './kit';
import { MODULE_COUNT, MODULE_GROUPS } from './Platform';

/**
 * Hero: line-by-line headline, a slow drifting brand light, and the real
 * dashboard that tilts upright as the visitor scrolls. The floating cards
 * repeat what is on that screenshot (showcase school data), nothing more.
 */
export function Hero() {
  const t = useT();
  const ty = useType();
  const calm = useCalm();
  const stage = useRef<HTMLDivElement>(null);

  // The dashboard stands up and grows as it comes into view.
  const { scrollYProgress } = useScroll({ target: stage, offset: ['start end', 'start 0.25'] });
  const rotateX = useTransform(scrollYProgress, [0, 1], calm ? [0, 0] : [18, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], calm ? [1, 1] : [0.9, 1]);
  // Floating cards drift at their own speed (parallax), no looping animation.
  const { scrollY } = useScroll();
  const yA = useTransform(scrollY, [0, 900], calm ? [0, 0] : [0, -90]);
  const yB = useTransform(scrollY, [0, 900], calm ? [0, 0] : [0, -40]);
  const yC = useTransform(scrollY, [0, 900], calm ? [0, 0] : [0, -130]);

  const lines = [t('Run your entire school or madrasa.'), t('From one intelligent platform.')];

  return (
    <section className="relative overflow-hidden">
      <style>{`
        @keyframes lp-drift-a { 0%,100% { transform: translate3d(-8%, 0, 0) } 50% { transform: translate3d(8%, 6%, 0) } }
        @keyframes lp-drift-b { 0%,100% { transform: translate3d(6%, 4%, 0) } 50% { transform: translate3d(-6%, -4%, 0) } }
        .lp-drift-a { animation: lp-drift-a 22s ease-in-out infinite }
        .lp-drift-b { animation: lp-drift-b 28s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .lp-drift-a, .lp-drift-b { animation: none } }
      `}</style>

      {/* Background: faint dot grid fading out, two slow warm lights */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(12,10,9,0.07) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          maskImage: 'radial-gradient(ellipse 70% 55% at 50% 0%, #000 30%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 55% at 50% 0%, #000 30%, transparent 75%)',
        }}
      />
      <div aria-hidden className="absolute inset-x-0 top-0 h-[1100px] pointer-events-none">
        <div
          className="lp-drift-a absolute left-[8%] top-[-120px] w-[620px] h-[620px] rounded-full"
          style={{ background: 'radial-gradient(closest-side, rgba(245,119,34,0.20), rgba(245,119,34,0))', filter: 'blur(30px)' }}
        />
        <div
          className="lp-drift-b absolute right-[4%] top-[380px] w-[760px] h-[620px] rounded-full"
          style={{ background: 'radial-gradient(closest-side, rgba(253,186,116,0.28), rgba(253,186,116,0))', filter: 'blur(40px)' }}
        />
      </div>

      <div className="relative mx-auto max-w-6xl px-6 pt-16 md:pt-24 text-center flex flex-col items-center">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
          <span className="inline-flex items-center rounded-full bg-white/80 px-3.5 py-1.5" style={{ border: `1px solid ${C.line}`, boxShadow: '0 1px 2px rgba(12,10,9,0.05)' }}>
            <Eyebrow>{t('School and madrasa management for Bangladesh')}</Eyebrow>
          </span>
        </motion.div>

        <h1 className="mt-7 text-[36px] sm:text-[50px] md:text-[64px] lg:text-[72px] max-w-[26ch]" style={{ ...ty.h1, color: C.text }}>
          {lines.map((line, i) => (
            <span key={i} className="block overflow-hidden pb-[0.08em]" style={{ textWrap: 'balance' } as React.CSSProperties}>
              <motion.span
                className="block"
                style={i === 1 ? { color: '#a8a29e' } : undefined}
                initial={{ y: '105%' }}
                animate={{ y: 0 }}
                transition={{ duration: 0.8, ease: EASE, delay: 0.1 + i * 0.12 }}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.4 }}
          className="mt-6 max-w-[60ch] text-[17px] md:text-[19px]"
          style={{ ...ty.lead, color: C.text2 }}
        >
          {t('Manage admissions, students, fees, attendance, exams, communication and AI insights from one platform, built for Bangladesh.')}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.5 }}
          className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
        >
          <PrimaryButton to="/request-demo">
            {t('Book a demo')}
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={2} aria-hidden />
          </PrimaryButton>
          <SecondaryButton to="/login">{t('Sign in to your institution')}</SecondaryButton>
        </motion.div>
      </div>

      {/* The product, standing up as you scroll */}
      <motion.div
        ref={stage}
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.35 }}
        className="relative mx-auto max-w-[1200px] px-4 sm:px-6 mt-14 md:mt-20"
        style={{ perspective: 1600 }}
      >
        <div className="hidden md:block relative">
          <motion.div style={{ rotateX, scale, transformOrigin: '50% 0%' }}>
            <Frame>
              <Shot name="hero-dashboard" eager alt={t('The PeopleNIT SMS dashboard: money collected, bKash and Nagad payments to check, attendance today and admissions')} />
            </Frame>
          </motion.div>

          {/* Floating cards: values seen on the dashboard above */}
          <FloatCard style={{ y: yA }} delay={1.0} className="-right-6 lg:-right-14 top-[18%]" icon={Banknote} tone="#15803d">
            <p className="text-[13px] font-medium" style={{ color: C.text }}>{t('Nagad TrxID received')}</p>
            <p className="text-xs" style={{ color: C.muted }}>Jarin Rahman · ৳1,200</p>
          </FloatCard>
          <FloatCard style={{ y: yB }} delay={1.15} className="-right-4 lg:-right-10 top-[52%]" icon={ShieldAlert} tone={C.button}>
            <p className="text-[13px] font-medium" style={{ color: C.text }}>{t('AI flagged 1 student as high risk')}</p>
            <p className="text-xs" style={{ color: C.muted }}>{t('Main factors explained')}</p>
          </FloatCard>
          <FloatCard style={{ y: yB }} delay={1.3} className="left-[18%] lg:left-[20%] -bottom-7" icon={UserCheck} tone="#2563eb">
            <p className="text-[13px] font-medium" style={{ color: C.text }}>{t('Attendance today')}</p>
            <p className="text-xs" style={{ color: C.muted }}>{t('15 of 420 students absent')}</p>
          </FloatCard>

          <motion.div
            style={{ y: yC }}
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.9 }}
            className="absolute -left-4 lg:-left-12 -bottom-16"
          >
            <Phone name="phone-today" alt={t('The Today screen on a phone')} className="w-[170px] lg:w-[210px]" />
          </motion.div>
        </div>

        <div className="md:hidden flex justify-center">
          <Phone name="phone-today" alt={t('The Today screen on a phone')} className="w-[250px]" />
        </div>
      </motion.div>

      <Stats />
      <ProofStrip />
    </section>
  );
}

function FloatCard({
  children,
  icon: Icon,
  tone,
  className,
  style,
  delay,
}: {
  children: React.ReactNode;
  icon: React.ElementType;
  tone: string;
  className: string;
  style: React.ComponentProps<typeof motion.div>['style'];
  delay: number;
}) {
  return (
    <motion.div
      style={style}
      initial={{ opacity: 0, scale: 0.9, y: 12 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: EASE, delay }}
      className={`absolute z-10 ${className}`}
    >
      <div
        className="flex items-center gap-3 rounded-2xl bg-white/90 pl-3 pr-5 py-3 transition-transform duration-200 hover:-translate-y-0.5"
        style={{ border: `1px solid ${C.line}`, boxShadow: '0 18px 40px -16px rgba(12,10,9,0.28)', backdropFilter: 'blur(8px)' }}
      >
        <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${tone}14`, color: tone }}>
          <Icon className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden />
        </span>
        <div className="text-left">{children}</div>
      </div>
    </motion.div>
  );
}

/** Real counts only: the feature list length, its groups, two languages, one login. */
function Stats() {
  const t = useT();
  const ty = useType();
  const items = [
    { n: MODULE_COUNT, label: 'features in one login' },
    { n: MODULE_GROUPS, label: 'module groups you switch on or off' },
    { n: 2, label: 'languages: Bangla and English' },
    { n: 1, label: 'app for office, teachers and parents' },
  ];
  return (
    <div className="relative mx-auto max-w-6xl px-6 pt-28 md:pt-32">
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-[20px] overflow-hidden" style={{ background: C.line, border: `1px solid ${C.line}` }}>
        {items.map((x) => (
          <div key={x.label} className="p-6 md:p-8 bg-white">
            <dt className="sr-only">{t(x.label)}</dt>
            <dd>
              <Counter to={x.n} className="block text-[40px] md:text-[52px]" style={{ ...ty.h1, color: C.text }} />
              <span className="mt-1 block text-sm" style={{ color: C.text2 }}>{t(x.label)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ProofStrip() {
  const t = useT();
  const items = [
    { icon: Languages, title: 'Bangla and English', body: 'Every screen, for every person' },
    { icon: Banknote, title: 'bKash and Nagad', body: 'Parents pay you directly with a TrxID' },
    { icon: MessageSquareText, title: 'SMS to any mobile', body: 'Through a Bangladeshi SMS gateway' },
    { icon: Smartphone, title: 'Works on any phone', body: 'Teachers mark attendance on mobile' },
  ];
  return (
    <div className="relative mx-auto max-w-6xl px-6 pt-12 pb-6">
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-8">
        {items.map((x, i) => (
          <motion.li
            key={x.title}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, ease: EASE, delay: i * 0.06 }}
            className="flex gap-3"
          >
            <x.icon className="w-4 h-4 mt-1 shrink-0" strokeWidth={2} style={{ color: C.button }} aria-hidden />
            <div>
              <p className="text-[15px] font-medium" style={{ color: C.text }}>{t(x.title)}</p>
              <p className="mt-0.5 text-sm" style={{ color: C.muted }}>{t(x.body)}</p>
            </div>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
