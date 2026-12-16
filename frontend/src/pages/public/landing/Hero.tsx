import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, MessageSquareText, ReceiptText } from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, PrimaryButton, SERIF, Shot, Window } from './kit';

/** Two cards that land on the screenshot: an absence SMS and a stamped receipt. */
function FloatingCards() {
  const t = useT();
  const reduce = useReducedMotion();
  const [stamp, setStamp] = useState(!!reduce);
  useEffect(() => {
    if (reduce) return;
    const id = setTimeout(() => setStamp(true), 2600);
    return () => clearTimeout(id);
  }, [reduce]);
  return (
    <>
      <motion.div
        initial={{ opacity: 0, x: 24, y: 8 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 22, delay: 1.4 }}
        className="hidden md:flex absolute -right-4 lg:-right-10 -top-7 w-72 rounded-xl p-3 gap-3"
        style={{ background: C.card, border: `1px solid ${C.line}`, boxShadow: '0 18px 40px -16px rgba(31,27,22,0.35)' }}
      >
        <span className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center" style={{ background: C.accentSoft }}>
          <MessageSquareText className="w-4 h-4" strokeWidth={1.5} style={{ color: C.accentInk }} />
        </span>
        <div className="min-w-0 text-left">
          <p className="text-xs font-medium" style={{ color: C.text }}>{t('SMS sent to guardian')}</p>
          <p className="mt-0.5 text-xs leading-snug" style={{ color: C.text2 }}>{t('Nusrat Jahan was absent today.')}</p>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 30, rotate: -2 }}
        animate={{ opacity: 1, y: 0, rotate: -2 }}
        transition={{ type: 'spring', stiffness: 180, damping: 20, delay: 2 }}
        className="hidden md:block absolute -left-4 lg:-left-10 -bottom-6 w-64 rounded-xl p-4 text-left"
        style={{ background: '#fffdf8', border: `1px solid ${C.line}`, boxShadow: '0 18px 40px -16px rgba(31,27,22,0.35)' }}
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium" style={{ color: C.text2 }}>{t('Fee receipt')}</p>
          <ReceiptText className="w-4 h-4" strokeWidth={1.5} style={{ color: C.muted }} />
        </div>
        <p className="mt-3 text-sm" style={{ color: C.text }}>Ayesha Rahman</p>
        <p className="text-xs" style={{ color: C.muted }}>{t('December tuition')}</p>
        <p className="mt-2 text-[24px] leading-none font-medium tabular-nums" style={{ color: C.text }}>৳1,500</p>
        <p className="mt-3 pt-3 text-[11px] font-mono" style={{ borderTop: '1px dashed rgba(31,27,22,0.18)', color: C.muted }}>bKash · TrxID</p>
        <AnimatePresence>
          {stamp && (
            <motion.span
              initial={{ opacity: 0, scale: 1.6, rotate: -18 }}
              animate={{ opacity: 1, scale: 1, rotate: -12 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18 }}
              className="absolute right-4 top-11 px-2.5 py-1 rounded-md text-xs font-semibold tracking-wide"
              style={{ color: C.ok, border: `2px solid ${C.ok}`, background: 'rgba(220,252,231,0.6)' }}
            >
              {t('PAID')}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
    </>
  );
}

export function Hero() {
  const t = useT();
  const words = t('Run your school or madrasa from one register').split(' ');

  return (
    <section className="relative overflow-hidden">
      {/* Ruled register paper with its red margin line: the world of the product */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, transparent 0, transparent calc(50% - 560px), rgba(220,38,38,0.16) calc(50% - 560px), rgba(220,38,38,0.16) calc(50% - 559px), transparent calc(50% - 559px)), repeating-linear-gradient(to bottom, transparent 0, transparent 35px, rgba(31,27,22,0.055) 35px, rgba(31,27,22,0.055) 36px)',
          maskImage: 'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
        }}
      />

      <div className="relative mx-auto max-w-6xl px-6 pt-16 md:pt-24 text-center">
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="inline-flex items-center gap-2 h-8 px-3 rounded-full text-[13px]"
          style={{ background: C.card, border: `1px solid ${C.line}`, color: C.text2 }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: C.ok }} />
          {t('For schools, madrasas and colleges in Bangladesh')}
        </motion.p>

        <h1
          className="mt-6 mx-auto max-w-4xl text-[48px] sm:text-[64px] md:text-[84px] leading-[1] "
          style={{ fontFamily: SERIF, letterSpacing: '-0.015em', color: C.text }}
        >
          {words.map((w, i) => (
            <motion.span
              key={`${w}-${i}`}
              className="inline-block mr-[0.22em]"
              initial={{ opacity: 0, y: 24, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.1 + i * 0.06 }}
            >
              {w === 'register' || w === 'রেজিস্টার' ? <em className="not-italic" style={{ color: C.button }}>{w}</em> : w}
            </motion.span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.55 }}
          className="mt-6 mx-auto max-w-2xl text-lg md:text-xl leading-[1.6]"
          style={{ color: C.text2 }}
        >
          {t('School management, admissions CRM, AI, a website builder and parent chat in one app for institutions in Bangladesh, in Bangla and English.')}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.7 }}
          className="mt-9 flex flex-wrap items-center justify-center gap-3"
        >
          <PrimaryButton to="/request-demo">
            {t('Book a demo')}
            <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
          </PrimaryButton>
          <Link
            to="/login"
            className="h-12 inline-flex items-center px-5 rounded-[10px] text-[15px] transition-colors duration-150 hover:bg-[#efe9df]"
            style={{ color: C.text, border: `1px solid ${C.line}`, background: C.card }}
          >
            {t('Sign in to your institution')}
          </Link>
        </motion.div>
      </div>

      {/* The product, rising from below */}
      <motion.div
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, ease: EASE, delay: 0.5 }}
        className="relative mx-auto max-w-6xl px-4 sm:px-6 mt-16 md:mt-20 pb-4"
      >
        <div className="relative">
          <Window title={`PeopleNIT SMS · ${t('Dashboard')}`}>
            <Shot src="dashboard" eager alt={t('The PeopleNIT SMS dashboard: money collected, bKash and Nagad payments to check, attendance today and admissions')} />
          </Window>
          <FloatingCards />
        </div>
      </motion.div>
      <div aria-hidden className="h-16" />
    </section>
  );
}
