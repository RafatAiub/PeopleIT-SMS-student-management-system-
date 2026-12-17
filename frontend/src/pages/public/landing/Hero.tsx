import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Banknote, Languages, MessageSquareText, Smartphone } from 'lucide-react';
import { useT } from '@/i18n';
import { C, Counter, EASE, Eyebrow, Frame, Phone, PrimaryButton, SecondaryButton, Shot, useCalm, useType } from './kit';
import { MODULE_COUNT, MODULE_GROUPS } from './Platform';

/**
 * Hero (v6, FairLaunch-style): a very large centred display headline, a red
 * pill call to action, and the real dashboard on a soft grey stage that
 * stands upright as the visitor scrolls. Then a strip of big real numbers.
 */
export function Hero() {
  const t = useT();
  const ty = useType();
  const calm = useCalm();
  const stage = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({ target: stage, offset: ['start end', 'start 0.25'] });
  const rotateX = useTransform(scrollYProgress, [0, 1], calm ? [0, 0] : [14, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], calm ? [1, 1] : [0.92, 1]);

  const lines = [t('Run your entire school or madrasa'), t('in one app, Bangla and English')];

  return (
    <section className="relative overflow-hidden">
      <div className="relative mx-auto max-w-7xl px-6 pt-16 md:pt-24 text-center flex flex-col items-center">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
          <Eyebrow center label="School and madrasa management for Bangladesh" />
        </motion.div>

        <h1 className="mt-7 text-[42px] sm:text-[60px] lg:text-[80px] max-w-[20ch] lg:max-w-none" style={{ ...ty.h1, color: C.text }}>
          {lines.map((line, i) => (
            <span key={i} className="block overflow-hidden pb-[0.08em]" style={{ textWrap: 'balance' } as React.CSSProperties}>
              <motion.span
                className="block"
                style={i === 1 ? { color: '#b5b5b5' } : undefined}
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
          className="mt-7 max-w-[56ch] text-[17px] md:text-[19px]"
          style={{ ...ty.lead, color: C.text2 }}
        >
          {t('Admissions, students, fees, attendance, exams, parent messages and AI risk alerts, built for schools and madrasas in Bangladesh.')}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.5 }}
          className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
        >
          <PrimaryButton to="/request-demo" tone="brand" withArrow>{t('Book a demo')}</PrimaryButton>
          <SecondaryButton to="/login">{t('Sign in to your institution')}</SecondaryButton>
        </motion.div>
      </div>

      {/* The product on a soft grey stage, standing up as you scroll */}
      <motion.div
        ref={stage}
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.35 }}
        className="relative mx-auto max-w-[1240px] px-4 sm:px-6 mt-14 md:mt-20"
        style={{ perspective: 1600 }}
      >
        <div className="hidden md:block rounded-[32px] p-6 lg:p-10" style={{ background: C.alt }}>
          <motion.div style={{ rotateX, scale, transformOrigin: '50% 0%' }}>
            <Frame>
              <Shot name="hero-dashboard" eager alt={t('The PeopleNIT SMS dashboard: money collected, bKash and Nagad payments to check, attendance today and admissions')} />
            </Frame>
          </motion.div>
        </div>

        <div className="md:hidden flex justify-center rounded-[28px] py-8" style={{ background: C.alt }}>
          <Phone name="phone-today" alt={t('The Today screen on a phone')} className="w-[240px]" />
        </div>
      </motion.div>

      <Stats />
      <ProofStrip />
    </section>
  );
}

/** Real counts only: the feature list length, its groups, two languages. */
function Stats() {
  const t = useT();
  const ty = useType();
  const items = [
    { n: MODULE_COUNT, label: 'features in one login' },
    { n: MODULE_GROUPS, label: 'module groups you switch on or off' },
    { n: 2, label: 'languages: Bangla and English' },
  ];
  return (
    <div className="relative mx-auto max-w-7xl px-6 pt-24 md:pt-32">
      <dl className="grid grid-cols-1 sm:grid-cols-3">
        {items.map((x, i) => (
          <div
            key={x.label}
            className={`py-6 sm:py-2 sm:px-8 first:sm:pl-0 ${i > 0 ? 'border-t sm:border-t-0 sm:border-l' : ''}`}
            style={{ borderColor: C.line }}
          >
            <dt className="sr-only">{t(x.label)}</dt>
            <dd>
              <Counter to={x.n} className="block text-[64px] md:text-[88px]" style={{ ...ty.h1, color: C.text }} />
              <span className="mt-2 block text-[15px]" style={{ color: C.text2 }}>{t(x.label)}</span>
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
    <div className="relative mx-auto max-w-7xl px-6 pt-14 pb-6">
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {items.map((x, i) => (
          <motion.li
            key={x.title}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, ease: EASE, delay: i * 0.06 }}
            className="rounded-[20px] p-5"
            style={{ background: C.alt }}
          >
            <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center">
              <x.icon className="w-4 h-4" strokeWidth={1.75} style={{ color: C.text }} aria-hidden />
            </span>
            <p className="mt-4 text-[15px] font-medium" style={{ color: C.text }}>{t(x.title)}</p>
            <p className="mt-0.5 text-sm" style={{ color: C.text2 }}>{t(x.body)}</p>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
