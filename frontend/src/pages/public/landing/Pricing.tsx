// Pricing and plans (2026-12-19): the front-page price list. Every number
// comes from GET /public/pricing (the super-admin's price list), never from
// this file. When that call fails or is still loading, the section is hidden.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { useT } from '@/i18n';
import { usePublicPricing } from '@/api/pricing.api';
import { priceForStudents, slabRange, taka, whatsappDigits } from '@/lib/pricing';
import { C, FONT_BODY, PrimaryButton, Reveal, SectionHead, useType } from './kit';

export function Pricing() {
  const t = useT();
  const ty = useType();
  const { data } = usePublicPricing();
  const [students, setStudents] = useState('150');

  if (!data || data.slabs.length === 0) return null;

  const n = Math.max(0, Math.trunc(Number(students) || 0));
  const { total } = priceForStudents(data.slabs, n);
  const wa = whatsappDigits(data.supportWhatsapp);

  const rangeLabel = (i: number) => {
    const { from, to } = slabRange(data.slabs, i);
    if (from === 0 && to !== null) return t('Under {n} students', { n: String(to + 1) });
    if (to === null) return t('{n}+ students', { n: String(from) });
    return t('{from}–{to} students', { from: String(from), to: String(to) });
  };

  return (
    <section id="pricing" className="scroll-mt-20 py-24 md:py-32" style={{ background: C.alt }}>
      <div className="mx-auto max-w-7xl px-6">
        <SectionHead
          eyebrow="Pricing"
          title={t('Pay per student, every month')}
          body={t('The more students you have, the less each one costs. Try the paid plan free for 30 days.')}
        />

        <div className="mt-14 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* Price list */}
          <Reveal className="rounded-3xl bg-white p-6 md:p-8">
            <h3 className="text-[22px]" style={{ ...ty.h3, color: C.text }}>{t('Paid plan · every feature')}</h3>
            <ul className="mt-5">
              {data.slabs.map((s, i) => (
                <li key={s.minStudents} className="flex items-baseline justify-between gap-4 py-4" style={{ borderTop: `1px solid ${C.line}` }}>
                  <div>
                    <p className="text-[16px]" style={{ ...ty.body, color: C.text }}>{rangeLabel(i)}</p>
                    {s.minimum > 0 && (
                      <p className="text-[14px]" style={{ ...ty.body, color: C.muted }}>{t('Minimum {amount} a month', { amount: taka(s.minimum) })}</p>
                    )}
                  </div>
                  <p className="shrink-0 tabular-nums" style={{ fontFamily: FONT_BODY, color: C.text }}>
                    <span className="text-[26px] font-semibold">{taka(s.rate)}</span>
                    <span className="ml-1 text-[14px]" style={{ color: C.text2 }}>{t('per student')}</span>
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-2 rounded-2xl p-5" style={{ background: C.alt }}>
              <p className="text-[16px] font-medium" style={{ fontFamily: FONT_BODY, color: C.text }}>
                {t('Free plan · up to {n} students', { n: String(data.freeStudentCap) })}
              </p>
              <p className="mt-1 text-[14px]" style={{ ...ty.body, color: C.text2 }}>
                {t('Student records, classes, attendance and notices. No time limit.')}
              </p>
              <Link
                to="/signup?plan=free"
                className="mt-3 inline-block text-[15px] font-medium underline underline-offset-4 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ fontFamily: FONT_BODY, color: C.text }}
              >
                {t('Start on the Free plan')}
              </Link>
            </div>
          </Reveal>

          {/* Calculator */}
          <Reveal delay={0.08} className="flex flex-col">
            <div className="rounded-3xl p-6 md:p-8 flex flex-col h-full" style={{ background: C.dark, color: C.darkText }}>
              <label htmlFor="lp-students" className="text-[16px]" style={{ fontFamily: FONT_BODY, color: C.darkText2 }}>
                {t('How many students?')}
              </label>
              <input
                id="lp-students"
                type="number"
                min={1}
                inputMode="numeric"
                value={students}
                onChange={(e) => setStudents(e.target.value)}
                className="mt-3 h-14 w-full rounded-2xl px-5 text-[22px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                style={{ background: C.darkCard, border: `1px solid ${C.darkLine}`, color: C.darkText, fontFamily: FONT_BODY }}
              />
              <p className="mt-8 text-[15px]" style={{ fontFamily: FONT_BODY, color: C.darkText2 }}>{t('Your monthly price')}</p>
              <p className="mt-1 tabular-nums" aria-live="polite" style={{ fontFamily: FONT_BODY }}>
                <span data-testid="lp-price" className="text-[48px] md:text-[56px] font-semibold leading-none">{taka(total)}</span>
                <span className="ml-2 text-[16px]" style={{ color: C.darkText2 }}>{t('per month')}</span>
              </p>
              <p className="mt-4 text-[15px]" style={{ ...ty.body, color: C.darkText2 }}>{t('30 days free. Then pay by bKash, Nagad or bank, no card needed.')}</p>
              <div className="mt-auto pt-8 flex flex-wrap items-center gap-3">
                <PrimaryButton to="/signup?plan=trial" tone="brand" withArrow>{t('Start 30-day free trial')}</PrimaryButton>
                {wa && (
                  <a
                    href={`https://wa.me/${wa}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium text-white border border-white/20 transition-colors duration-200 hover:border-white/60 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <MessageCircle className="w-4 h-4" strokeWidth={1.5} aria-hidden />
                    {t('Ask on WhatsApp')}
                  </a>
                )}
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
