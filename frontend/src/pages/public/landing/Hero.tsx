import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Banknote, Languages, MessageSquareText, Smartphone } from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, Eyebrow, Frame, Phone, PrimaryButton, SecondaryButton, Shot, useType } from './kit';

export function Hero() {
  const t = useT();
  const ty = useType();

  return (
    <section className="relative overflow-hidden">
      {/* One soft brand glow behind the product, nothing else decorative */}
      <div
        aria-hidden
        className="absolute left-1/2 top-[420px] -translate-x-1/2 w-[1100px] h-[700px] pointer-events-none"
        style={{ background: 'radial-gradient(closest-side, rgba(245,119,34,0.16), rgba(245,119,34,0) 70%)', filter: 'blur(20px)' }}
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="relative mx-auto max-w-6xl px-6 pt-16 md:pt-24 text-center flex flex-col items-center"
      >
        <Eyebrow>{t('School and madrasa management for Bangladesh')}</Eyebrow>
        <h1 className="mt-6 text-[38px] sm:text-[52px] md:text-[64px] max-w-[18ch]" style={{ ...ty.h1, color: C.text }}>
          {t('Run your school or madrasa from one app')}
        </h1>
        <p className="mt-6 max-w-[58ch] text-[17px] md:text-[19px]" style={{ ...ty.lead, color: C.text2 }}>
          {t('School management, admissions CRM, AI, a website builder and parent chat in one app for institutions in Bangladesh, in Bangla and English.')}
        </p>
        <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto">
          <PrimaryButton to="/request-demo">
            {t('Book a demo')}
            <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2} aria-hidden />
          </PrimaryButton>
          <SecondaryButton to="/login">{t('Sign in to your institution')}</SecondaryButton>
        </div>
      </motion.div>

      {/* The product */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 0.15 }}
        className="relative mx-auto max-w-[1200px] px-4 sm:px-6 mt-14 md:mt-20"
      >
        {/* Desktop and tablet: the full dashboard */}
        <div className="hidden md:block relative">
          <Frame>
            <Shot
              name="hero-dashboard"
              eager
              alt={t('The PeopleNIT SMS dashboard: money collected, bKash and Nagad payments to check, attendance today and admissions')}
            />
          </Frame>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.85 }}
            className="absolute -left-4 lg:-left-12 -bottom-10"
          >
            <Phone name="phone-today" alt={t('The Today screen on a phone')} className="w-[170px] lg:w-[210px]" />
          </motion.div>
        </div>

        {/* Phone: the app as teachers and principals see it on mobile */}
        <div className="md:hidden flex justify-center">
          <Phone name="phone-today" alt={t('The Today screen on a phone')} className="w-[250px]" />
        </div>
      </motion.div>

      <ProofStrip />
    </section>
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
    <div className="relative mx-auto max-w-6xl px-6 pt-24 md:pt-28 pb-6">
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-8">
        {items.map((x) => (
          <li key={x.title} className="flex gap-3">
            <x.icon className="w-4 h-4 mt-1 shrink-0" strokeWidth={2} style={{ color: C.button }} aria-hidden />
            <div>
              <p className="text-[15px] font-medium" style={{ color: C.text }}>{t(x.title)}</p>
              <p className="mt-0.5 text-sm" style={{ color: C.muted }}>{t(x.body)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
