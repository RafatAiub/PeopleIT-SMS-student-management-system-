import PDFDocument from 'pdfkit';
import { drawInstitutionHeader, resolveLogoBuffer, type PdfInstitution } from '../../utils/pdfHeader';
import { enableBanglaText } from '../../utils/pdfFonts';
import { cardLabel, dayName, localDigits, type CardLang, type CardLabelKey } from './admitCard.labels';

// =============================================================================
// Admit cards + seat plans — pdfkit layouts (same stack as the report card:
// pure JS, no headless browser; Bangla through enableBanglaText's Hind
// Siliguri shim, so Bangla names, subjects and labels shape correctly).
//
//  renderAdmitCardsPdf  — A4 portrait, 2 (full width) or 4 (2 x 2) cards a page
//  renderSeatPlanPdf    — 'list': room-wise seat list; 'door': one big sheet
//                         per room for the door (classes, roll ranges, counts)
// =============================================================================

const INK = '#0a0a0a';
const MUTED = '#525252';
const LINE = '#a3a3a3';
const SOFT = '#f5f5f5';

export interface RoutineRow {
  date: Date;
  subject: string;
  startTime: string;
  endTime: string;
}

export interface AdmitCardData {
  name: string;
  studentCode: string;
  roll: string | null;
  className: string | null;
  sectionName: string | null;
  photo: Buffer | null;
  seat: string | null;
  routine: RoutineRow[];
  /** QR (PNG) holding the signed verify link (FRONTEND_URL/verify/admit/<token>). */
  qr?: Buffer | null;
}

export interface AdmitCardsInput {
  institution: PdfInstitution;
  examName: string;
  sessionLabel: string | null;
  perPage: 2 | 4;
  /** Label language (default both). */
  lang?: CardLang;
  cards: AdmitCardData[];
}

function collect(doc: PDFKit.PDFDocument): Promise<Buffer> {
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  return new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

function fmtDate(d: Date): string {
  const dt = new Date(d);
  return `${String(dt.getUTCDate()).padStart(2, '0')}/${String(dt.getUTCMonth() + 1).padStart(2, '0')}/${dt.getUTCFullYear()}`;
}
function fmtTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  if (Number.isNaN(h)) return t;
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Fits an image buffer into a box; false when pdfkit cannot decode it. */
function tryImage(doc: PDFKit.PDFDocument, buf: Buffer | null, x: number, y: number, w: number, h: number): boolean {
  if (!buf) return false;
  try {
    doc.image(buf, x, y, { fit: [w, h], align: 'center', valign: 'center' });
    return true;
  } catch {
    return false;
  }
}

function drawCard(doc: PDFKit.PDFDocument, input: AdmitCardsInput, logo: Buffer | null, card: AdmitCardData, x: number, y: number, w: number, h: number) {
  const compact = input.perPage === 4;
  const lang: CardLang = input.lang ?? 'both';
  const L = (k: CardLabelKey) => cardLabel(k, lang);
  const D = (v: string) => localDigits(v, lang);
  const pad = compact ? 9 : 14;
  const fs = (n: number) => (compact ? n * 0.82 : n);
  const ix = x + pad;
  const iw = w - pad * 2;

  doc.rect(x, y, w, h).lineWidth(1.2).strokeColor(INK).stroke();
  doc.rect(x + 3, y + 3, w - 6, h - 6).lineWidth(0.4).strokeColor(LINE).stroke();

  // Header: logo, school, title band, exam.
  let cy = y + pad;
  const logoSize = compact ? 28 : 38;
  const hasLogo = tryImage(doc, logo, ix, cy, logoSize, logoSize);
  const textX = hasLogo ? ix + logoSize + 6 : ix;
  const textW = iw - (hasLogo ? logoSize + 6 : 0) * 2;
  doc.font('Helvetica-Bold').fontSize(fs(13)).fillColor(INK).text(input.institution.name || 'Institution', textX, cy, { width: textW, align: 'center', lineBreak: false, ellipsis: true });
  cy = doc.y + 1;
  if (input.institution.address) {
    doc.font('Helvetica').fontSize(fs(7.5)).fillColor(MUTED).text(input.institution.address, textX, cy, { width: textW, align: 'center', lineBreak: false, ellipsis: true });
    cy = doc.y;
  }
  cy = Math.max(cy + 3, y + pad + (hasLogo ? logoSize - 6 : 0));
  const bandH = fs(17);
  doc.rect(x + w / 2 - fs(80), cy, fs(160), bandH).fill(INK);
  doc.font('Helvetica-Bold').fontSize(fs(10)).fillColor('#ffffff').text(L('title'), x + w / 2 - fs(80), cy + fs(3.5), { width: fs(160), align: 'center', lineBreak: false });
  cy += bandH + 3;
  const examLine = input.sessionLabel ? `${input.examName} - ${input.sessionLabel}` : input.examName;
  doc.font('Helvetica-Bold').fontSize(fs(9.5)).fillColor(INK).text(examLine, ix, cy, { width: iw, align: 'center', lineBreak: false, ellipsis: true });
  cy = doc.y + 5;

  // Student details + photo box.
  const photoW = compact ? 46 : 62;
  const photoH = compact ? 56 : 74;
  const photoX = x + w - pad - photoW;
  const detailsTop = cy;
  doc.rect(photoX, detailsTop, photoW, photoH).lineWidth(0.6).strokeColor(LINE).stroke();
  if (!tryImage(doc, card.photo, photoX + 1, detailsTop + 1, photoW - 2, photoH - 2)) {
    doc.font('Helvetica').fontSize(fs(7)).fillColor(LINE).text(L('photo'), photoX, detailsTop + photoH / 2 - 4, { width: photoW, align: 'center' });
  }
  const rows: Array<[string, string]> = [
    [L('name'), card.name],
    [L('studentId'), card.studentCode],
    [L('class'), [card.className, card.sectionName].filter(Boolean).join(' - ') || '-'],
    [L('roll'), D(card.roll || '-')],
  ];
  if (card.seat) rows.push([L('seat'), card.seat]);
  const labelW = compact ? 66 : 92;
  const valueW = photoX - ix - labelW - 6;
  const rowH = fs(13);
  rows.forEach(([label, value], i) => {
    const ry = detailsTop + i * rowH;
    doc.font('Helvetica').fontSize(fs(8)).fillColor(MUTED).text(label, ix, ry, { width: labelW, lineBreak: false, ellipsis: true });
    doc.font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(fs(i === 0 ? 9.5 : 9)).fillColor(INK).text(value, ix + labelW, ry - (i === 0 ? 1 : 0), { width: valueW, lineBreak: false, ellipsis: true });
  });
  cy = Math.max(detailsTop + rows.length * rowH, detailsTop + photoH) + 6;

  // Routine table, fitted to the space above the signatures.
  const sigBlock = compact ? 30 : 38;
  const tableBottom = y + h - pad - sigBlock;
  const headH = fs(13);
  const lineH = fs(11.5);
  const cols = compact
    ? [{ label: L('date'), w: 0.3 }, { label: L('subject'), w: 0.42 }, { label: L('time'), w: 0.28 }]
    : [{ label: L('date'), w: 0.17 }, { label: L('day'), w: 0.09 }, { label: L('subject'), w: 0.46 }, { label: L('time'), w: 0.28 }];
  doc.rect(ix, cy, iw, headH).fill(SOFT);
  let cx = ix;
  doc.font('Helvetica-Bold').fontSize(fs(7.5)).fillColor(INK);
  for (const c of cols) {
    doc.text(c.label, cx + 3, cy + fs(3), { width: iw * c.w - 6, lineBreak: false });
    cx += iw * c.w;
  }
  cy += headH;
  const room = Math.max(0, Math.floor((tableBottom - cy) / lineH));
  const routine = card.routine;
  const shown = routine.length > room ? routine.slice(0, Math.max(0, room - 1)) : routine;
  if (routine.length === 0) {
    doc.font('Helvetica-Oblique').fontSize(fs(7.5)).fillColor(MUTED).text(L('noRoutine'), ix, cy + 3, { width: iw, align: 'center' });
    cy += lineH;
  }
  shown.forEach((r) => {
    const cells = compact
      ? [D(fmtDate(r.date)), r.subject, D(`${fmtTime(r.startTime)}-${fmtTime(r.endTime)}`)]
      : [D(fmtDate(r.date)), dayName(r.date, lang), r.subject, D(`${fmtTime(r.startTime)} - ${fmtTime(r.endTime)}`)];
    let tx = ix;
    doc.font('Helvetica').fontSize(fs(7.5)).fillColor(INK);
    cells.forEach((v, i) => {
      doc.text(v, tx + 3, cy + fs(2), { width: iw * cols[i].w - 6, lineBreak: false, ellipsis: true });
      tx += iw * cols[i].w;
    });
    doc.moveTo(ix, cy + lineH).lineTo(ix + iw, cy + lineH).lineWidth(0.3).strokeColor(LINE).stroke();
    cy += lineH;
  });
  if (shown.length < routine.length) {
    doc.font('Helvetica-Oblique').fontSize(fs(7)).fillColor(MUTED).text(`+${D(String(routine.length - shown.length))} ${cardLabel('more', lang === 'bn' ? 'bn' : 'en')}`, ix, cy + 2, { width: iw, align: 'center' });
  }

  // Signatures, with the QR between them.
  const sigY = y + h - pad - (compact ? 10 : 12);
  // The verify link makes a ~41x41 QR; 48 pt (17 mm) keeps each square ~0.4 mm
  // so cheap phones scan it from an inkjet print (26 pt was ~0.22 mm).
  const qrSize = compact ? 48 : 60;
  tryImage(doc, card.qr ?? null, x + w / 2 - qrSize / 2, sigY + (compact ? 8 : 10) - qrSize, qrSize, qrSize);
  const sigW = iw * 0.38;
  doc.moveTo(ix, sigY).lineTo(ix + sigW, sigY).lineWidth(0.6).strokeColor(INK).stroke();
  doc.moveTo(ix + iw - sigW, sigY).lineTo(ix + iw, sigY).stroke();
  doc.font('Helvetica').fontSize(fs(7.5)).fillColor(MUTED);
  doc.text(L('classTeacher'), ix, sigY + 2, { width: sigW, align: 'center', lineBreak: false });
  doc.text(L('head'), ix + iw - sigW, sigY + 2, { width: sigW, align: 'center', lineBreak: false });
}

export async function renderAdmitCardsPdf(input: AdmitCardsInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 18, info: { Title: `Admit cards - ${input.examName}` } });
  enableBanglaText(doc);
  const done = collect(doc);
  const logo = input.institution.logoUrl ? await resolveLogoBuffer(input.institution.logoUrl) : null;

  const m = 18;
  const gap = 10;
  const pageW = doc.page.width - m * 2;
  const pageH = doc.page.height - m * 2;
  const cardH = (pageH - gap) / 2;
  const cardW = input.perPage === 4 ? (pageW - gap) / 2 : pageW;
  const slots = input.perPage === 4
    ? [[0, 0], [1, 0], [0, 1], [1, 1]]
    : [[0, 0], [0, 1]];

  input.cards.forEach((card, i) => {
    const slot = i % input.perPage;
    if (i > 0 && slot === 0) doc.addPage();
    const [col, row] = slots[slot];
    drawCard(doc, input, logo, card, m + col * (cardW + gap), m + row * (cardH + gap), cardW, cardH);
  });
  if (input.cards.length === 0) {
    doc.font('Helvetica').fontSize(12).fillColor(MUTED).text('No admit cards to print.', m, m + 40, { width: pageW, align: 'center' });
  }
  doc.end();
  return done;
}

// ── Seat plan ─────────────────────────────────────────────────────────────

export interface SeatPlanPdfRoom {
  name: string;
  building: string | null;
  capacity: number;
  seats: Array<{ seatNo: number; label: string; roll: string | null; name: string; className: string | null; sectionName: string | null; studentCode: string }>;
  summary: Array<{ className: string; sectionName: string | null; count: number; rolls: string }>;
}

export interface SeatPlanPdfInput {
  institution: PdfInstitution;
  examName: string;
  type: 'list' | 'door';
  rooms: SeatPlanPdfRoom[];
}

const LIST_COLS = [
  { key: 'seatNo', label: 'Seat no.', w: 0.09 },
  { key: 'label', label: 'Position', w: 0.13 },
  { key: 'roll', label: 'Roll / রোল', w: 0.1 },
  { key: 'name', label: 'Name / নাম', w: 0.32 },
  { key: 'cls', label: 'Class / শ্রেণি', w: 0.2 },
  { key: 'code', label: 'Student ID', w: 0.16 },
] as const;

function listHeader(doc: PDFKit.PDFDocument, x: number, y: number, w: number): number {
  doc.rect(x, y, w, 18).fill(INK);
  let cx = x;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
  for (const c of LIST_COLS) {
    doc.text(c.label, cx + 4, y + 5, { width: w * c.w - 8, lineBreak: false });
    cx += w * c.w;
  }
  return y + 18;
}

export async function renderSeatPlanPdf(input: SeatPlanPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 36, info: { Title: `Seat plan - ${input.examName}` } });
  enableBanglaText(doc);
  const done = collect(doc);
  const x = doc.page.margins.left;
  const w = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const bottom = doc.page.height - doc.page.margins.bottom;

  if (input.rooms.length === 0) {
    await drawInstitutionHeader(doc, input.institution, 'Seat plan / আসন বিন্যাস', input.examName);
    doc.font('Helvetica').fontSize(11).fillColor(MUTED).text('No seat plan yet.', x, doc.y, { width: w, align: 'center' });
  }

  for (let ri = 0; ri < input.rooms.length; ri++) {
    const room = input.rooms[ri];
    if (ri > 0) doc.addPage();
    const roomTitle = room.building ? `${room.name} (${room.building})` : room.name;

    if (input.type === 'door') {
      await drawInstitutionHeader(doc, input.institution, input.examName, 'Seat plan / আসন বিন্যাস');
      doc.font('Helvetica').fontSize(14).fillColor(MUTED).text('Room / কক্ষ', x, doc.y + 6, { width: w, align: 'center' });
      doc.font('Helvetica-Bold').fontSize(48).fillColor(INK).text(roomTitle, x, doc.y + 2, { width: w, align: 'center' });
      doc.font('Helvetica').fontSize(12).fillColor(MUTED).text(`Students / পরীক্ষার্থী: ${room.seats.length}   Seats / আসন: ${room.capacity}`, x, doc.y + 4, { width: w, align: 'center' });
      let y = doc.y + 18;
      const colW = [0.3, 0.14, 0.42, 0.14];
      const heads = ['Class / শ্রেণি', 'Section', 'Roll numbers / রোল নম্বর', 'Count'];
      doc.rect(x, y, w, 24).fill(INK);
      let cx = x;
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#ffffff');
      heads.forEach((hd, i) => {
        doc.text(hd, cx + 6, y + 7, { width: w * colW[i] - 12, lineBreak: false });
        cx += w * colW[i];
      });
      y += 24;
      for (const s of room.summary) {
        const cells = [s.className, s.sectionName ?? '-', s.rolls || '-', String(s.count)];
        doc.font('Helvetica').fontSize(13);
        const hgt = Math.max(28, doc.heightOfString(cells[2], { width: w * colW[2] - 12 }) + 14);
        if (y + hgt > bottom - 60) {
          doc.addPage();
          y = doc.page.margins.top;
        }
        cx = x;
        cells.forEach((v, i) => {
          doc.font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(13).fillColor(INK).text(v, cx + 6, y + 7, { width: w * colW[i] - 12 });
          cx += w * colW[i];
        });
        doc.moveTo(x, y + hgt).lineTo(x + w, y + hgt).lineWidth(0.5).strokeColor(LINE).stroke();
        y += hgt;
      }
      const sigY = bottom - 24;
      doc.moveTo(x + w - 200, sigY).lineTo(x + w, sigY).lineWidth(0.6).strokeColor(INK).stroke();
      doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Invigilator / পরিদর্শক', x + w - 200, sigY + 3, { width: 200, align: 'center' });
      continue;
    }

    await drawInstitutionHeader(doc, input.institution, `Seat plan / আসন বিন্যাস - ${roomTitle}`, input.examName);
    let y = listHeader(doc, x, doc.y, w);
    room.seats.forEach((s, i) => {
      if (y + 16 > bottom - 14) {
        doc.addPage();
        y = listHeader(doc, x, doc.page.margins.top, w);
      }
      if (i % 2 === 1) doc.rect(x, y, w, 16).fill(SOFT);
      const cells: Record<(typeof LIST_COLS)[number]['key'], string> = {
        seatNo: String(s.seatNo),
        label: s.label,
        roll: s.roll ?? '-',
        name: s.name,
        cls: [s.className, s.sectionName].filter(Boolean).join(' - ') || '-',
        code: s.studentCode,
      };
      let cx = x;
      for (const c of LIST_COLS) {
        doc.font(c.key === 'name' ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor(INK).text(cells[c.key], cx + 4, y + 4, { width: w * c.w - 8, lineBreak: false, ellipsis: true });
        cx += w * c.w;
      }
      y += 16;
    });
    doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(`${room.seats.length} of ${room.capacity} seats used`, x, Math.min(y + 6, bottom - 10), { width: w, align: 'right' });
  }

  doc.end();
  return done;
}
