import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DocModel, DocTable, KV } from './printDesign.logic';

// P3: HTML rendering of the server-built document model (same labels, numbers
// and words as the PDF — only the drawing differs). Coordinates are in PDF
// points; the page is scaled to the container width.

const PAPER_PT: Record<DocModel['paper'], { w: number; h: number | null; margin: number }> = {
  A4: { w: 595, h: 842, margin: 36 },
  A5: { w: 420, h: 595, margin: 24 },
  A4_2COPY: { w: 595, h: 842, margin: 24 },
  THERMAL_80: { w: 227, h: null, margin: 8 },
};

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;700&display=swap';
const FONT = "'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif";

function useBanglaFont() {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
}

const KVRows: React.FC<{ rows: KV[]; fs: number; labelRatio: number; alignRight?: boolean }> = ({ rows, fs, labelRatio, alignRight }) => (
  <div>
    {rows.map((r, i) => (
      <div key={i} style={{ display: 'flex', gap: 4, marginBottom: 1.5 }}>
        <span style={{ width: `${labelRatio * 100}%`, color: '#475569', fontSize: fs * 0.9 }}>{r.label}:</span>
        <span style={{ flex: 1, textAlign: alignRight ? 'right' : 'left', fontSize: r.strong ? fs * 1.05 : fs, fontWeight: r.strong ? 700 : 400 }}>{r.value}</span>
      </div>
    ))}
  </div>
);

const Table: React.FC<{ t: DocTable; fs: number; accent: string; compact: boolean }> = ({ t, fs, accent, compact }) => {
  const cols = compact && t.headers.length > 2 ? [0, t.headers.length - 1] : t.headers.map((_, i) => i);
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: fs, marginBottom: 6 }}>
      <thead>
        <tr style={{ background: `${accent}1a` }}>
          {cols.map((c) => (
            <th key={c} style={{ textAlign: t.align[c], padding: 4, color: accent, fontSize: fs * 0.9, fontWeight: 700, width: `${t.widths[c] * 100}%` }}>{t.headers[c]}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.rows.map((row, i) => (
          <tr key={i} style={{ borderBottom: '0.5px solid #cbd5e1' }}>
            {cols.map((c) => (
              <td key={c} style={{ textAlign: t.align[c], padding: '3px 4px' }}>{row[c]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/** One document at natural point size. */
const DocBody: React.FC<{ m: DocModel; copyLabel?: string | null }> = ({ m, copyLabel }) => {
  const compact = m.paper === 'THERMAL_80';
  const fs = compact ? Math.min(m.fontSize, 9) : m.fontSize;
  const accent = m.accentColor;
  const box = Math.round(fs * 5.4);
  return (
    <div style={{ position: 'relative', fontFamily: FONT, color: '#0f172a', lineHeight: 1.25 }}>
      {m.watermark && (
        <div aria-hidden style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', overflow: 'hidden' }}>
          <span style={{ transform: 'rotate(-30deg)', fontSize: compact ? 40 : 90, fontWeight: 700, color: accent, opacity: 0.07, whiteSpace: 'nowrap' }}>{m.watermark}</span>
        </div>
      )}
      {copyLabel && (
        <div style={{ textAlign: 'right' }}>
          <span style={{ border: `0.75px solid ${accent}`, color: accent, borderRadius: 3, padding: '1px 6px', fontSize: fs * 0.8, fontWeight: 700 }}>{copyLabel}</span>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexDirection: compact ? 'column' : 'row' }}>
        {!compact && (
          <div style={{ width: box, minWidth: box }}>{m.header.logoUrl && <img src={m.header.logoUrl} alt="" style={{ maxWidth: box, maxHeight: box }} />}</div>
        )}
        <div style={{ flex: 1, textAlign: 'center', width: '100%' }}>
          {compact && m.header.logoUrl && <img src={m.header.logoUrl} alt="" style={{ maxWidth: 36, maxHeight: 36, margin: '0 auto' }} />}
          {m.header.name && <div style={{ fontSize: fs * (compact ? 1.35 : 1.7), fontWeight: 700, color: accent }}>{m.header.name}</div>}
          {m.header.nameAlt && <div style={{ fontSize: fs * (compact ? 1.05 : 1.25), fontWeight: 700 }}>{m.header.nameAlt}</div>}
          {m.header.lines.map((l, i) => (
            <div key={i} style={{ fontSize: fs * (compact ? 0.8 : 0.85), color: '#475569' }}>{l}</div>
          ))}
        </div>
        {!compact && (
          <div style={{ width: box, minWidth: box }}>{m.photoUrl && <img src={m.photoUrl} alt="" style={{ maxWidth: box, maxHeight: box, marginLeft: 'auto' }} />}</div>
        )}
      </div>
      <div style={{ borderTop: `1.5px solid ${accent}`, margin: '4px 0 6px' }} />
      <div style={{ textAlign: 'center', marginBottom: 8 }}>
        <span style={{ display: 'inline-block', border: `1px solid ${accent}`, borderRadius: 3, padding: '2px 14px', color: accent, fontWeight: 700, fontSize: fs * 1.25 }}>{m.title}</span>
      </div>
      {m.banner && <div style={{ background: '#fffbeb', border: '1px solid #f59e0b', color: '#92400e', fontWeight: 700, fontSize: fs * 0.85, padding: 4, marginBottom: 6 }}>{m.banner}</div>}
      {compact ? (
        <KVRows rows={[...m.meta, ...m.party]} fs={fs} labelRatio={0.42} />
      ) : (
        <div style={{ display: 'flex', gap: 16 }}>
          <div style={{ width: '56%' }}><KVRows rows={m.party} fs={fs} labelRatio={0.36} /></div>
          <div style={{ flex: 1 }}><KVRows rows={m.meta} fs={fs} labelRatio={0.42} alignRight /></div>
        </div>
      )}
      <div style={{ height: 6 }} />
      {m.table && <Table t={m.table} fs={fs} accent={accent} compact={compact} />}
      {m.totals.length > 0 && (
        <div style={{ marginLeft: 'auto', width: compact ? '100%' : '48%', minWidth: compact ? undefined : 200, marginBottom: 4 }}>
          <KVRows rows={m.totals} fs={fs} labelRatio={0.55} alignRight />
        </div>
      )}
      {m.amountInWords && <div style={{ fontWeight: 700, fontSize: fs * 0.95, marginBottom: 6 }}>{m.amountInWords}</div>}
      {m.payments && <Table t={m.payments} fs={fs * 0.9} accent={accent} compact={compact} />}
      {m.notes && <div style={{ fontSize: fs * 0.85, color: '#475569', marginBottom: 6 }}>{m.notes}</div>}
      {m.signatures.length > 0 && (
        <div style={{ display: 'flex', marginTop: compact ? 18 : 30 }}>
          {m.signatures.map((s, i) => (
            <div key={i} style={{ flex: 1, padding: '0 10%', textAlign: 'center' }}>
              <div style={{ height: 28, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', marginTop: -28 }}>
                {s.image && <img src={s.image} alt="" style={{ maxHeight: 28, maxWidth: '100%' }} />}
              </div>
              <div style={{ borderTop: '0.75px solid #94a3b8', paddingTop: 3, fontSize: fs * 0.85, color: '#475569' }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}
      {m.footer && <div style={{ marginTop: 6, textAlign: 'center', fontSize: fs * 0.8, color: '#475569' }}>{m.footer}</div>}
    </div>
  );
};

/** Paper-shaped, width-fitted preview of a document model. */
export const DocPreview: React.FC<{ model: DocModel }> = ({ model }) => {
  useBanglaFont();
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [innerH, setInnerH] = useState(0);
  const paper = PAPER_PT[model.paper];

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const update = () => {
      setScale(el.clientWidth / paper.w);
      setInnerH(inner.current?.scrollHeight ?? 0);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, [paper.w, model]);

  const pageH = paper.h ?? innerH + paper.margin * 2;
  const twoCopy = model.paper === 'A4_2COPY';
  const halfH = pageH / 2;

  return (
    <div ref={outer} className="w-full" style={{ maxWidth: model.paper === 'THERMAL_80' ? 320 : undefined, margin: '0 auto' }}>
      <div style={{ height: pageH * scale, position: 'relative', overflow: 'hidden' }} className="rounded-md shadow-md ring-1 ring-slate-200 bg-white">
        <div style={{ width: paper.w, height: pageH, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0, background: '#fff' }}>
          {twoCopy ? (
            <>
              <div style={{ position: 'absolute', top: paper.margin, left: paper.margin, right: paper.margin, height: halfH - paper.margin * 2, overflow: 'hidden' }}>
                <div ref={inner}><DocBody m={model} copyLabel={model.copyLabels.office} /></div>
              </div>
              <div style={{ position: 'absolute', top: halfH, left: 18, right: 18, borderTop: '0.5px dashed #94a3b8' }} />
              <div style={{ position: 'absolute', top: halfH + paper.margin, left: paper.margin, right: paper.margin, height: halfH - paper.margin * 2, overflow: 'hidden' }}>
                <DocBody m={model} copyLabel={model.copyLabels.student} />
              </div>
            </>
          ) : (
            <div style={{ position: 'absolute', top: paper.margin, left: paper.margin, right: paper.margin }}>
              <div ref={inner}><DocBody m={model} /></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
