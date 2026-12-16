import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BookOpenText,
  CalendarCheck2,
  ClipboardList,
  LayoutDashboard,
  MessageSquareText,
  ReceiptText,
  Users,
} from 'lucide-react';
import { useT } from '@/i18n';
import { C, CountUp, EASE, PrimaryButton, SERIF, Tick, Window } from './kit';

const ROWS: Array<{ roll: number; name: string; status: 'P' | 'A' | 'L' }> = [
  { roll: 1, name: 'Ayesha Rahman', status: 'P' },
  { roll: 2, name: 'Tanvir Hossain', status: 'P' },
  { roll: 3, name: 'Nusrat Jahan', status: 'A' },
  { roll: 4, name: 'Arif Chowdhury', status: 'P' },
  { roll: 5, name: 'Sumaiya Akter', status: 'L' },
  { roll: 6, name: 'Rafi Islam', status: 'P' },
  { roll: 7, name: 'Mehjabin Sultana', status: 'P' },
];

const STEP_MS = 420;

/** Plays the register once: rows mark in turn, then the SMS and the receipt. */
function useRegisterSequence() {
  const reduce = useReducedMotion();
  const total = ROWS.length + 3; // rows, sms toast, receipt, stamp
  const [step, setStep] = useState(reduce ? total : 0);
  useEffect(() => {
    if (reduce) return;
    const start = setTimeout(() => {
      let s = 0;
      const id = setInterval(() => {
        s += 1;
        setStep(s);
        if (s >= total) clearInterval(id);
      }, STEP_MS);
    }, 900);
    return () => clearTimeout(start);
  }, [reduce, total]);
  return step;
}

function Sidebar() {
  const t = useT();
  const items = [
    { icon: LayoutDashboard, label: 'Dashboard' },
    { icon: CalendarCheck2, label: 'Attendance', active: true },
    { icon: ReceiptText, label: 'Fees' },
    { icon: ClipboardList, label: 'Exams' },
    { icon: BookOpenText, label: 'Hifz' },
    { icon: Users, label: 'Parents' },
  ];
  return (
    <aside className="hidden lg:flex flex-col w-52 shrink-0 p-3 gap-0.5" style={{ background: C.ink }}>
      <p className="px-3 pt-1 pb-3 text-[13px] font-medium" style={{ color: '#efe9de' }}>
        Al-Noor Model Madrasa
      </p>
      {items.map((i) => (
        <div
          key={i.label}
          className="h-9 px-3 flex items-center gap-2.5 rounded-lg text-[13px]"
          style={{
            color: i.active ? '#fff7f0' : '#aaa398',
            background: i.active ? 'rgba(245,119,34,0.18)' : undefined,
            boxShadow: i.active ? 'inset 0 1px 0 rgba(255,255,255,0.06)' : undefined,
          }}
        >
          <i.icon className="w-4 h-4" strokeWidth={1.5} style={{ color: i.active ? C.accent : '#8a847a' }} />
          {t(i.label)}
        </div>
      ))}
    </aside>
  );
}

function Register({ step }: { step: number }) {
  const t = useT();
  const marked = Math.min(step, ROWS.length);
  const present = ROWS.slice(0, marked).filter((r) => r.status !== 'A').length;
  const label = { P: t('Present'), A: t('Absent'), L: t('Late') };
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center justify-between px-5 h-14" style={{ borderBottom: `1px solid ${C.line}` }}>
        <div>
          <p className="text-sm font-medium" style={{ color: C.text }}>{t('Class 6 · Section A')}</p>
          <p className="text-xs font-mono" style={{ color: C.muted }}>{t('Thursday, 17 December')}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-mono tabular-nums" style={{ color: C.text2 }}>
            {t('{p} of {n} present', { p: present, n: ROWS.length })}
          </p>
          <div className="mt-1.5 h-1 w-28 rounded-full overflow-hidden" style={{ background: C.raised }}>
            <motion.div
              className="h-full rounded-full origin-left"
              style={{ background: C.ok }}
              animate={{ scaleX: present / ROWS.length }}
              initial={false}
              transition={{ duration: 0.4, ease: EASE }}
            />
          </div>
        </div>
      </div>
      <ul>
        {ROWS.map((r, i) => {
          const on = i < marked;
          return (
            <li
              key={r.roll}
              className="flex items-center gap-3 px-5 h-11 text-sm transition-colors duration-300"
              style={{
                borderTop: i ? `1px solid ${C.line}` : undefined,
                background: on && i === marked - 1 && step <= ROWS.length ? 'rgba(245,119,34,0.06)' : undefined,
              }}
            >
              <span className="w-6 text-xs font-mono tabular-nums" style={{ color: C.muted }}>{String(r.roll).padStart(2, '0')}</span>
              <span className="flex-1 truncate" style={{ color: C.text }}>{r.name}</span>
              <span className="w-24 flex justify-end">
                <AnimatePresence>
                  {on && (
                    <motion.span
                      initial={{ opacity: 0, x: 6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.25, ease: EASE }}
                      className="inline-flex items-center gap-2 text-xs"
                      style={{ color: r.status === 'A' ? C.bad : C.text2 }}
                    >
                      {r.status === 'P' ? <Tick draw /> : <span className="w-4 text-center font-mono font-medium">{r.status}</span>}
                      <span className="hidden sm:inline">{label[r.status]}</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SidePanel({ step }: { step: number }) {
  const t = useT();
  const smsOn = step >= ROWS.length + 1;
  const receiptOn = step >= ROWS.length + 2;
  const stampOn = step >= ROWS.length + 3;
  return (
    <div className="hidden md:flex flex-col gap-3 w-72 shrink-0 p-4" style={{ borderLeft: `1px solid ${C.line}`, background: '#faf7f1' }}>
      <div className="rounded-xl p-4" style={{ background: C.card, border: `1px solid ${C.line}` }}>
        <p className="text-xs" style={{ color: C.muted }}>{t('Collected today')}</p>
        <p className="mt-1 text-[28px] leading-none font-medium" style={{ color: C.text }}>
          <CountUp to={18450} prefix="৳" duration={2.2} />
        </p>
        <p className="mt-2 text-xs" style={{ color: C.ok }}>{t('12 receipts · 3 by bKash')}</p>
      </div>

      <div className="relative h-[76px]">
        <AnimatePresence>
          {smsOn && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="absolute inset-0 rounded-xl p-3 flex gap-3"
              style={{ background: C.card, border: `1px solid ${C.line}` }}
            >
              <span className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center" style={{ background: C.accentSoft }}>
                <MessageSquareText className="w-4 h-4" strokeWidth={1.5} style={{ color: C.accentInk }} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium" style={{ color: C.text }}>{t('SMS sent to guardian')}</p>
                <p className="mt-0.5 text-xs leading-snug" style={{ color: C.text2 }}>
                  {t('Nusrat Jahan was absent today.')}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {receiptOn && (
          <motion.div
            initial={{ opacity: 0, y: 24, rotate: -1 }}
            animate={{ opacity: 1, y: 0, rotate: 1.5 }}
            transition={{ type: 'spring', stiffness: 180, damping: 20 }}
            className="relative rounded-xl p-4"
            style={{ background: '#fffdf8', border: `1px solid ${C.line}`, boxShadow: '0 12px 28px rgba(31,27,22,0.10)' }}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium" style={{ color: C.text2 }}>{t('Fee receipt')}</p>
              <p className="text-[11px] font-mono" style={{ color: C.muted }}>INV-2026-000142</p>
            </div>
            <p className="mt-3 text-sm" style={{ color: C.text }}>Ayesha Rahman</p>
            <p className="text-xs" style={{ color: C.muted }}>{t('December tuition')}</p>
            <p className="mt-2 text-[26px] leading-none font-medium tabular-nums" style={{ color: C.text }}>৳1,500</p>
            <p className="mt-3 pt-3 text-[11px] font-mono" style={{ borderTop: `1px dashed rgba(31,27,22,0.18)`, color: C.muted }}>
              bKash · TrxID 9KD71XQ2PA
            </p>
            <AnimatePresence>
              {stampOn && (
                <motion.span
                  initial={{ opacity: 0, scale: 1.6, rotate: -18 }}
                  animate={{ opacity: 1, scale: 1, rotate: -12 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                  className="absolute right-4 top-12 px-2.5 py-1 rounded-md text-xs font-semibold tracking-wide"
                  style={{ color: C.ok, border: `2px solid ${C.ok}`, background: 'rgba(220,252,231,0.6)' }}
                >
                  {t('PAID')}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Hero() {
  const t = useT();
  const step = useRegisterSequence();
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
        <Window title="PeopleNIT SMS · Attendance">
          <div className="flex">
            <Sidebar />
            <Register step={step} />
            <SidePanel step={step} />
          </div>
        </Window>
      </motion.div>
      <div aria-hidden className="h-16" />
    </section>
  );
}
