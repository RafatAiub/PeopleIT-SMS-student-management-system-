import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useT } from '@/i18n';
import { C, EASE, Reveal, SectionHead, useType } from './kit';

/**
 * "From first call to first fee collected": four numbered red steps and a
 * small fact table. Facts only: no setup-time claim (we have no verified
 * figure), payment methods as the manual TrxID flow supports them.
 */
const STEPS = [
  { title: 'Book a demo', body: 'Tell us about your institution. We call you back and show the app.', chip: 'A short call' },
  { title: 'We set up your classes and fee heads', body: 'Your classes, sections, fees and staff go in. Madrasa mode turns on if you need it.', chip: 'Done by our team' },
  { title: 'Add your students', body: 'Import them from Excel or add them one by one.', chip: 'Excel import' },
  { title: 'Parents pay, you approve', body: 'Parents pay to your own bKash or Nagad number and send the TrxID. Your office checks it and the receipt goes out.', chip: 'Receipt sent' },
];

const FACTS = [
  { k: 'Languages', v: 'Bangla, English' },
  { k: 'Payment methods', v: 'bKash, Nagad, Rocket, cash' },
  { k: 'Payment gateway', v: 'None needed' },
  { k: 'Works on', v: 'Computer and any phone' },
];

export function GetStarted() {
  const t = useT();
  const ty = useType();
  return (
    <section id="start" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-6 grid lg:grid-cols-[5fr_7fr] gap-12 lg:gap-16">
        <div className="lg:sticky lg:top-28 self-start">
          <SectionHead eyebrow="How to get started" title={t('From first call to first fee collected')} />
          <Reveal delay={0.1}>
            <dl className="mt-10 rounded-[24px] overflow-hidden" style={{ border: `1px solid ${C.line}` }}>
              {FACTS.map((f, i) => (
                <div key={f.k} className="grid grid-cols-[1fr_1.3fr] gap-4 px-5 py-4" style={{ borderTop: i ? `1px solid ${C.line}` : undefined }}>
                  <dt className="text-sm" style={{ color: C.text2 }}>{t(f.k)}</dt>
                  <dd className="text-sm font-medium" style={{ color: C.text }}>{t(f.v)}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>

        <ol className="space-y-3">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.5, ease: EASE, delay: i * 0.08 }}
              className="rounded-[24px] p-6 md:p-8 flex gap-5 md:gap-7"
              style={{ background: C.alt }}
            >
              <span
                className="shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-full flex items-center justify-center text-white text-[20px] md:text-[22px]"
                style={{ ...ty.h3, background: C.brand, fontVariantNumeric: 'tabular-nums' }}
                aria-hidden
              >
                {ty.bn ? (i + 1).toLocaleString('bn-BD') : i + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[20px] md:text-[24px]" style={{ ...ty.h3, color: C.text }}>{t(s.title)}</p>
                <p className="mt-2 text-[15px] md:text-[16px] max-w-[52ch]" style={{ ...ty.body, color: C.text2 }}>{t(s.body)}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white text-[13px] font-medium" style={{ color: C.text }}>
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} style={{ color: C.brand }} aria-hidden />
                  {t(s.chip)}
                </span>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
