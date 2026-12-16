import React from 'react';
import { useT } from '@/i18n';
import { C, Reveal, SectionHead, Shot, useType } from './kit';

type Tile = { span: string; title: string; body: string; shot: string; alt: string; imgW: string };

/**
 * Everyday work as a feature grid of tiles (bento): each tile has a heading,
 * one line and a real screenshot crop that runs off the bottom-right corner.
 */
const TILES: Tile[] = [
  {
    span: 'lg:col-span-7',
    title: 'Attendance in a minute',
    body: 'Mark a class in a minute, by day or by week. Holidays and weekends lock themselves.',
    shot: 'tile-attendance',
    alt: 'The weekly attendance register with holidays locked',
    imgW: 'w-[760px]',
  },
  {
    span: 'lg:col-span-5',
    title: 'bKash and Nagad, checked by your office',
    body: 'Parents send a bKash or Nagad TrxID, your office checks it, the receipt is issued.',
    shot: 'tile-trxid',
    alt: 'Fees and billing: invoices, collected, outstanding and bKash / Nagad TrxIDs to check',
    imgW: 'w-[640px]',
  },
  {
    span: 'lg:col-span-4',
    title: 'Results and GPA worked out',
    body: 'Enter marks by subject. GPA and result cards are worked out for you.',
    shot: 'tile-result',
    alt: 'Exam results with total marks, percentage and grade for each student',
    imgW: 'w-[620px]',
  },
  {
    span: 'lg:col-span-4',
    title: 'Hifz',
    body: 'Sabaq, Sabqi and Manzil every day, with para progress for each student.',
    shot: 'tile-hifz',
    alt: 'The Hifz daily sheet: Sabaq, Sabqi and Manzil for each student',
    imgW: 'w-[600px]',
  },
  {
    span: 'lg:col-span-4',
    title: 'Reports that answer questions',
    body: 'Collections, attendance and admissions by day, class or branch.',
    shot: 'analytics',
    alt: 'Analytics: collections, collection rate and outstanding fees with a daily chart',
    imgW: 'w-[640px]',
  },
];

export function Bento() {
  const t = useT();
  const ty = useType();
  return (
    <section id="features" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHead
          eyebrow={t('Everyday work')}
          title={t('One app for the whole school day')}
          body={t('Attendance, fees, exams, Hifz and reports, the way your office and teachers already work.')}
        />
        <div className="mt-14 grid lg:grid-cols-12 gap-4">
          {TILES.map((x, i) => (
            <Reveal key={x.shot} delay={(i % 3) * 0.05} className={x.span}>
              <article
                className="group h-full rounded-[20px] overflow-hidden flex flex-col"
                style={{ background: C.alt, border: `1px solid ${C.line}` }}
              >
                <div className="p-7 pb-0">
                  <h3 className="text-[19px]" style={{ ...ty.h3, color: C.text }}>{t(x.title)}</h3>
                  <p className="mt-2 text-[15px] max-w-[44ch]" style={{ ...ty.body, color: C.text2 }}>{t(x.body)}</p>
                </div>
                <div className="relative mt-7 h-[240px] md:h-[280px] overflow-hidden">
                  <div
                    className={`absolute left-7 top-0 ${x.imgW} max-w-none rounded-tl-xl overflow-hidden transition-transform duration-300 ease-out group-hover:-translate-y-1`}
                    style={{ border: `1px solid ${C.line}`, borderRight: 'none', borderBottom: 'none', boxShadow: '0 12px 32px -12px rgba(12,10,9,0.18)', background: '#fff' }}
                  >
                    <Shot name={x.shot} alt={t(x.alt)} />
                  </div>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
