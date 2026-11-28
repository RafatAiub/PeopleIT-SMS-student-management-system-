// P3 — print template settings, number words, document model, PDF output, export columns.
import PDFDocument from 'pdfkit';
import {
  buildSettings,
  defaultSettings,
  parseStoredSettings,
  SETTINGS_VERSION,
  TemplateSettingsSchema,
} from '../src/modules/print-templates/printTemplate.settings';
import {
  amountInWordsBn,
  amountInWordsEn,
  BN_0_99,
  formatAmount,
  integerToWordsBn,
  integerToWordsEn,
  toBanglaDigits,
} from '../src/modules/print-templates/numberWords';
import { buildDocModel, methodLabel, Translator } from '../src/modules/print-templates/printDocument.model';
import { renderDocumentsPdf } from '../src/modules/print-templates/printDocument.pdf';
import { sampleSource } from '../src/modules/print-templates/printSample';
import { INVOICE_EXPORT_COLUMNS, toCsv, type ExportRow } from '../src/modules/print-templates/invoiceExport';
import { banglaFontBuffers, enableBanglaText, hasBengali } from '../src/utils/pdfFonts';
import { toPdf as duesToPdf } from '../src/modules/fee-dues/export';

jest.setTimeout(60000);

const inst = { name: 'Green Valley School', nameBn: 'গ্রিন ভ্যালি শিক্ষা প্রতিষ্ঠান', address: 'মিরপুর, ঢাকা', phone: '01700000000', eiin: '123456' };

const pageCount = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;
const isPdf = (pdf: Buffer) => pdf.subarray(0, 5).toString('latin1') === '%PDF-' && pdf.toString('latin1').trimEnd().endsWith('%%EOF');
const embedsBangla = (pdf: Buffer) => /HindSiliguri/.test(pdf.toString('latin1'));

describe('P3 template settings', () => {
  it('defaults are valid for both types and carry the version', () => {
    for (const t of ['INVOICE', 'RECEIPT'] as const) {
      const d = defaultSettings(t);
      expect(TemplateSettingsSchema.safeParse(d).success).toBe(true);
      expect(d.version).toBe(SETTINGS_VERSION);
    }
    expect(defaultSettings('RECEIPT').paper).toBe('A5');
    expect(defaultSettings('INVOICE').paper).toBe('A4');
  });

  it('buildSettings merges a partial over the defaults and validates', () => {
    const s = buildSettings('INVOICE', { language: 'bn', fields: { studentPhoto: true }, header: { customLines: ['Estd. 1985'] } });
    expect(s.language).toBe('bn');
    expect(s.fields.studentPhoto).toBe(true);
    expect(s.fields.items).toBe(true); // untouched default kept
    expect(s.header.customLines).toEqual(['Estd. 1985']);
    expect(() => buildSettings('INVOICE', { accentColor: 'red' })).toThrow();
    expect(() => buildSettings('INVOICE', { paper: 'LETTER' })).toThrow();
    expect(() => buildSettings('INVOICE', { fontSize: 40 })).toThrow();
    expect(() => buildSettings('INVOICE', { signatures: [{ label: 'a' }, { label: 'b' }, { label: 'c' }, { label: 'd' }] })).toThrow();
    expect(() => buildSettings('INVOICE', { signatures: [{ label: 'x', image: 'data:text/html;base64,AAAA' }] })).toThrow();
  });

  it('parseStoredSettings never throws — corrupt rows fall back to defaults', () => {
    expect(parseStoredSettings('RECEIPT', null)).toEqual(defaultSettings('RECEIPT'));
    expect(parseStoredSettings('RECEIPT', { paper: 'nonsense' })).toEqual(defaultSettings('RECEIPT'));
    expect(parseStoredSettings('RECEIPT', { version: 0, paper: 'THERMAL_80' }).paper).toBe('THERMAL_80');
  });
});

describe('P3 numbers and words', () => {
  it('Bangla digits', () => {
    expect(toBanglaDigits('2026-10-31')).toBe('২০২৬-১০-৩১');
    expect(toBanglaDigits(1234567890)).toBe('১২৩৪৫৬৭৮৯০');
    expect(formatAmount(1234567.5)).toBe('12,34,567.50');
    expect(formatAmount(1200, true)).toBe('১,২০০.০০');
    expect(formatAmount(999)).toBe('999.00');
  });

  it('English words with lakh and crore', () => {
    expect(integerToWordsEn(0)).toBe('Zero');
    expect(integerToWordsEn(15)).toBe('Fifteen');
    expect(integerToWordsEn(101)).toBe('One Hundred One');
    expect(amountInWordsEn(1200)).toBe('One Thousand Two Hundred Taka Only');
    expect(amountInWordsEn(150000)).toBe('One Lakh Fifty Thousand Taka Only');
    expect(amountInWordsEn(12345678)).toBe('One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Taka Only');
    expect(amountInWordsEn(1500000000)).toBe('One Hundred Fifty Crore Taka Only');
    expect(amountInWordsEn(1200.5)).toBe('One Thousand Two Hundred Taka and Fifty Paisa Only');
  });

  it('Bangla words with লক্ষ and কোটি', () => {
    expect(BN_0_99).toHaveLength(100);
    expect(new Set(BN_0_99).size).toBe(100);
    expect(amountInWordsBn(1200)).toBe('এক হাজার দুইশত টাকা মাত্র');
    expect(integerToWordsBn(0)).toBe('শূন্য');
    expect(integerToWordsBn(99)).toBe('নিরানব্বই');
    expect(integerToWordsBn(250000)).toBe('দুই লক্ষ পঞ্চাশ হাজার');
    expect(integerToWordsBn(12345678)).toBe('এক কোটি তেইশ লক্ষ পঁয়তাল্লিশ হাজার ছয়শত আটাত্তর');
    expect(integerToWordsBn(1500000000)).toBe('একশত পঞ্চাশ কোটি');
    expect(amountInWordsBn(10.25)).toBe('দশ টাকা পঁচিশ পয়সা মাত্র');
  });
});

describe('P3 document model', () => {
  it('builds a bilingual invoice with previous dues and words', () => {
    const m = buildDocModel(sampleSource('INVOICE', inst), buildSettings('INVOICE', { fields: { previousDues: true } }));
    expect(m.title).toBe('Invoice / ফি ইনভয়েস');
    expect(m.header.name).toBe('Green Valley School');
    expect(m.header.nameAlt).toBe(inst.nameBn);
    expect(m.header.lines).toEqual(expect.arrayContaining(['মিরপুর, ঢাকা', 'EIIN / ইআইআইএন: 123456']));
    expect(m.table?.headers).toHaveLength(4); // discount column shown (sample has a discount)
    expect(m.totals.map((t) => t.value)).toContain('1,800.00'); // 1300 due + 500 previous
    expect(m.amountInWords).toContain('One Thousand Eight Hundred Taka Only');
    expect(m.amountInWords).toContain('এক হাজার আটশত টাকা মাত্র');
    expect(m.watermark).toBe('DUE / বকেয়া');
  });

  it('Bangla receipt with Bangla digits; hidden fields stay hidden', () => {
    const m = buildDocModel(
      sampleSource('RECEIPT', inst),
      buildSettings('RECEIPT', { language: 'bn', banglaDigits: true, fields: { roll: false, collector: false, amountInWords: true } }),
    );
    expect(m.title).toBe('টাকা প্রাপ্তির রসিদ');
    expect(m.header.name).toBe(inst.nameBn);
    expect(m.party.find((p) => p.label === 'রোল')).toBeUndefined();
    expect(m.totals.find((t) => t.label === 'প্রাপ্ত টাকা')?.value).toBe('১,০০০.০০');
    expect(m.totals.find((t) => t.label === 'আদায়কারী')).toBeUndefined();
    expect(m.amountInWords).toBe('কথায়: এক হাজার টাকা মাত্র');
    expect(m.signatures.map((s) => s.label)).toEqual(['গ্রহণকারী', 'প্রদানকারীর স্বাক্ষর']);
    expect(m.watermark).toBe('পরিশোধিত');
  });

  it('prints human labels for every payment method (incl. P2 counter methods)', () => {
    for (const code of ['CASH', 'BANK_TRANSFER', 'BANK', 'BKASH', 'NAGAD', 'BKASH_PERSONAL', 'NAGAD_PERSONAL', 'CHEQUE', 'OTHER', 'SSLCOMMERZ']) {
      expect(methodLabel(code, 'en')).not.toBe(code);
      expect(hasBengali(methodLabel(code, 'bn'))).toBe(true);
    }
    expect(methodLabel('BKASH_PERSONAL', 'bilingual')).toBe('bKash / বিকাশ');
    expect(methodLabel('SOME_NEW_CODE', 'en')).toBe('Some new code');
  });

  it('dates use Asia/Dhaka and Bangla month names', () => {
    const d = new Date('2026-10-31T20:00:00Z'); // already 1 Nov in Dhaka
    expect(new Translator('en', false).date(d)).toBe('1 Nov 2026');
    expect(new Translator('bn', true).date(d)).toBe('১ নভেম্বর ২০২৬');
    expect(new Translator('bn', false).month('2026-02')).toBe('ফেব্রুয়ারি 2026');
  });
});

describe('P3 PDF output', () => {
  it('a single invoice is a valid PDF that embeds the Bengali font', async () => {
    const pdf = await renderDocumentsPdf([buildDocModel(sampleSource('INVOICE', inst), defaultSettings('INVOICE'))]);
    expect(isPdf(pdf)).toBe(true);
    expect(embedsBangla(pdf)).toBe(true);
    expect(pageCount(pdf)).toBe(1);
  });

  it('page counts: 2-copy = 1 page per receipt, bulk 2-per-page, A5, thermal', async () => {
    const rcp = buildDocModel(sampleSource('RECEIPT', inst), buildSettings('RECEIPT', { paper: 'A4_2COPY' }));
    expect(pageCount(await renderDocumentsPdf([rcp, rcp]))).toBe(2);

    const inv = buildDocModel(sampleSource('INVOICE', inst), defaultSettings('INVOICE'));
    const five = [inv, inv, inv, inv, inv];
    expect(pageCount(await renderDocumentsPdf(five))).toBe(5);
    expect(pageCount(await renderDocumentsPdf(five, { perPage: 2 }))).toBe(3);

    const thermal = buildDocModel(sampleSource('RECEIPT', inst), buildSettings('RECEIPT', { paper: 'THERMAL_80' }));
    const tpdf = await renderDocumentsPdf([thermal]);
    expect(pageCount(tpdf)).toBe(1);
    expect(tpdf.toString('latin1')).toMatch(/\/MediaBox \[0 0 226\.77/);
  });

  it('a very long invoice still fits on one page (scaled down)', async () => {
    const src = sampleSource('INVOICE', inst);
    src.invoice.items = Array.from({ length: 40 }, (_, i) => ({ description: `ফি ${i + 1}`, amount: 100, discount: 0, netAmount: 100 }));
    const pdf = await renderDocumentsPdf([buildDocModel(src, buildSettings('INVOICE', { paper: 'A5' }))]);
    expect(pageCount(pdf)).toBe(1);
  });

  it('enableBanglaText: a Helvetica document embeds the Bangla font only when Bengali text is drawn', async () => {
    const render = (text: string) =>
      new Promise<Buffer>((resolve) => {
        const doc = new PDFDocument();
        const chunks: Buffer[] = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        enableBanglaText(doc);
        doc.font('Helvetica-Bold').text(text);
        doc.text('after'); // caller font restored
        doc.end();
      });
    const bn = await render('শিক্ষার্থী প্রতিষ্ঠান ক্ষ');
    expect(embedsBangla(bn)).toBe(true);
    expect(bn.toString('latin1')).toMatch(/Helvetica-Bold/);
    const en = await render('Student');
    expect(embedsBangla(en)).toBe(false);
  });

  it('Bangla conjuncts shape into ligature glyphs (the fontkit path pdfkit uses)', () => {
    // fontkit is pdfkit's own font engine; this is the same layout() call pdfkit makes when it embeds text.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fontkit = require('fontkit');
    const font = fontkit.create(banglaFontBuffers().regular);
    const names = (s: string): string[] => font.layout(s).glyphs.map((g: { name: string }) => g.name);
    expect(names('ক্ষ')).toEqual(['bnK_SSA']); // 3 code points -> 1 conjunct glyph
    const student = names('শিক্ষার্থী');
    expect(student).toContain('bnK_SSA');
    expect(student.indexOf('bnmI')).toBeLessThan(student.indexOf('bnSHA')); // i-matra reordered before its consonant
    expect(student.some((n) => /Reph/.test(n))).toBe(true); // র্ drawn as reph
    expect(names('প্রতিষ্ঠান')).toEqual(expect.arrayContaining(['bnP_RA', 'bnSS_TTHA']));
  });

  it('P4 dues PDF in the Bangla font stays on one page for a short report', async () => {
    const pdf = await duesToPdf(
      {
        key: 'dues', title: 'বকেয়া তালিকা', subtitle: 'শিক্ষার্থী', filters: [{ label: 'শ্রেণি', value: 'ষষ্ঠ' }],
        tables: [{ columns: [{ key: 'n', label: 'শিক্ষার্থী' }, { key: 'd', label: 'বকেয়া', type: 'money' }], rows: [{ n: 'প্রতিষ্ঠান', d: 1200 }] }],
        generatedAt: new Date().toISOString(),
      },
      inst,
    );
    expect(pageCount(pdf)).toBe(1);
    expect(embedsBangla(pdf)).toBe(true);
  });

  it('bank transfer and cheque have human labels', () => {
    expect(methodLabel('BANK_TRANSFER', 'en')).toBe('Bank transfer');
    expect(methodLabel('BANK_TRANSFER', 'bn')).toBe('ব্যাংক ট্রান্সফার');
    expect(methodLabel('CHEQUE', 'bilingual')).toBe('Cheque / চেক');
  });
});

describe('P3 invoice export', () => {
  it('CSV has the expected columns, a BOM and a formula guard', () => {
    const row: ExportRow = {
      invoiceNo: 'INV-1', studentName: '=HYPERLINK("x")', studentId: 'S1', className: 'Class 5', sectionName: 'A', roll: '3',
      month: '2026-10', issueDate: '2026-10-01', dueDate: '2026-10-10', status: 'UNPAID', total: 1200, paid: 0, due: 1200,
    };
    const csv = toCsv([row]).toString('utf8');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [header, line] = csv.slice(1).split('\r\n');
    expect(header).toBe(INVOICE_EXPORT_COLUMNS.map((c) => c.label).join(','));
    expect(header.split(',')).toEqual(['Invoice No', 'Student', 'Student ID', 'Class', 'Section', 'Roll', 'Month', 'Issue date', 'Due date', 'Status', 'Total', 'Paid', 'Due']);
    expect(line).toContain(`"'=HYPERLINK(""x"")"`);
    expect(line.endsWith('1200.00,0.00,1200.00')).toBe(true);
  });
});
