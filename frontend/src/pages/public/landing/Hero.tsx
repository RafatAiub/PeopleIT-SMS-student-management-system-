import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, Banknote, Languages, MessageSquareText, ShieldAlert, Smartphone } from 'lucide-react';
import { useT } from '@/i18n';
import { C, Counter, EASE, Eyebrow, Frame, Phone, PrimaryButton, SecondaryButton, Shot, useCalm, useType } from './kit';
import { MODULE_COUNT, MODULE_GROUPS } from './Platform';

/**
 * Hero: line-by-line headline on a plain warm page, and the real dashboard
 * that tilts upright as the visitor scrolls. The two cards beside it repeat
 * what is on that screenshot (showcase school data), nothing more.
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

  const lines = [t('Run your entire school or madrasa'), t('in one app, Bangla and English')];

  return (
    <section className="relative overflow-hidden">
      <div className="relative mx-auto max-w-6xl px-6 pt-16 md:pt-24 text-center flex flex-col items-center">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
          <Eyebrow center label="School and madrasa management for Bangladesh" />
        </motion.div>

        <h1 className="mt-7 text-[36px] sm:text-[50px] md:text-[60px] lg:text-[66px] max-w-[22ch] lg:max-w-none" style={{ ...ty.h1, color: C.text }}>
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
          {t('Admissions, students, fees, attendance, exams, parent messages and AI risk alerts, built for schools and madrasas in Bangladesh.')}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.5 }}
          className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
        >
          <PrimaryButton to="/request-demo">
            {t('Book a demo')}
            <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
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
          <FloatCard delay={1.0} className="-right-6 lg:-right-14 top-[18%]" icon={Banknote} tone="#15803d">
            <p className="text-[13px] font-medium" style={{ color: C.text }}>{t('Nagad TrxID received')}</p>
            <p className="text-xs" style={{ color: C.muted }}>Jarin Rahman · ৳1,200</p>
          </FloatCard>
          <FloatCard delay={1.15} className="-right-4 lg:-right-10 top-[52%]" icon={ShieldAlert} tone={C.button}>
            <p className="text-[13px] font-medium" style={{ color: C.text }}>{t('AI flagged 1 student as high risk')}</p>
            <p className="text-xs" style={{ color: C.muted }}>{t('Main factors explained')}</p>
          </FloatCard>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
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
  delay,
}: {
  children: React.ReactNode;
  icon: React.ElementType;
  tone: string;
  className: string;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE, delay }}
      className={`absolute z-10 ${className}`}
    >
      <div
        className="flex items-center gap-3 rounded-2xl bg-white pl-3 pr-5 py-3"
        style={{ border: `1px solid ${C.line}`, boxShadow: '0 16px 32px -16px rgba(12,10,9,0.24)' }}
      >
        <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${tone}14`, color: tone }}>
          <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden />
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
  ];
  return (
    <div className="relative mx-auto max-w-6xl px-6 pt-28 md:pt-32">
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-px rounded-[20px] overflow-hidden" style={{ background: C.line, border: `1px solid ${C.line}` }}>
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
            <x.icon className="w-4 h-4 mt-1 shrink-0" strokeWidth={1.75} style={{ color: C.button }} aria-hidden />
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
