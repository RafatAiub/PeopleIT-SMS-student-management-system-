# P3: invoice and receipt designer, Bangla PDFs, invoice export

Track P3 of `docs/plans/SAAS_PRODUCTION_PLAN.md`. Schools design their own invoices and money receipts, every fee print comes out as a server PDF in that design, and every shared PDF can print Bangla.

- Backend: `backend/src/modules/print-templates/**`, mounted at `/api/v1/print-templates`.
- Bangla font: `backend/src/utils/pdfFonts.ts` + `backend/assets/fonts/` (Hind Siliguri, SIL OFL 1.1, licence in `OFL-HindSiliguri.txt`).
- Frontend: `frontend/src/pages/settings/print/**` (designer), `frontend/src/pages/fees/PrintDocuments.tsx` (every invoice/receipt viewer, bulk print, export).
- Migration: `20261031110000_p3_print_templates` adds the `PrintDocType` enum and the `PrintTemplate` table. Nothing else.

## How to use

### Settings → Print designs (admins only)
- Pick **Money receipt** or **Invoice** at the top. Each type has its own designs.
- **Standard design** is built in and cannot be edited. Change anything and press **Save design** to create your own copy. **Save as new** copies the current form into a new design.
- A school can keep several named designs per type. One is the default (**Make default**). The default is what every print and PDF uses. **Use the standard design as default** switches back to the built-in one.
- **Reset to standard** puts a saved design's settings back to the standard layout (name kept). **Delete** removes it; if it was the default, prints fall back to the standard design.
- Options:
  - Paper: A4, A5, A4 with 2 copies (office copy + student copy with a cut line), 80 mm thermal roll.
  - Language: English, Bangla, or Bangla + English. Bangla digits (০১২৩…) when the language is Bangla.
  - Text size (7–14 pt) and accent colour (warns when the colour is too light to print).
  - Title override.
  - Header: logo, school name, Bangla name, address, phone, email, EIIN (all from Institution Profile / Branding), plus up to 4 extra lines.
  - What to show: student photo, ID, roll, class/section, guardian, month, due date, itemised lines, discounts, previous dues, payment method, collector, amount in words, payment history, notes.
  - Up to 3 signature lines, each with an optional PNG/JPEG signature image (max 200 KB).
  - Footer note / terms. Watermark: none, or automatic "PAID"/"DUE" (পরিশোধিত/বকেয়া in Bangla).
  - Office/student copy labels (2-copy paper).
- **Live preview** updates as you type. It shows the school's latest real invoice/receipt, or sample data. The server builds the preview from the same document model the PDF uses, so labels, numbers and amount-in-words match exactly. **PDF** opens the real PDF of the unsaved design.
- On a phone the preview sits under the form and scales to the screen width.

### Where the design is used
- Fees → Invoices → invoice drawer: **Print invoice** and each payment's **Receipt**.
- Fees → Collect fee: the receipt that opens after taking a payment, and **Print** on recent payments.
- Guardian / student **My fees**: **Invoice PDF** on every invoice card, and the receipt for each payment.
- All of these open a PDF viewer with **Print**, **Download PDF** and **Open** (use Open/Download on phones whose browser does not show inline PDFs).

### Bulk print and export (Fees → Invoices, admins and accountants)
- Tick invoices and press **Print selected (n)**, or press **Print all** to print every invoice matching the status filter and search (up to 500).
- Layout: one invoice per page (the design's paper size) or **two invoices per A4 page**. Output is one PDF, sorted by class and roll.
- **Export → Excel (.xlsx)** or **CSV**: invoice no, student, ID, class, section, roll, month, issue date, due date, status, total, paid, due. Excel has a totals row; CSV has a UTF-8 BOM so Excel opens Bangla names correctly, and cells starting with `= + - @` are prefixed with `'`.

## Bangla in every shared PDF
- pdfkit's built-in Helvetica has no Bengali glyphs. `pdfFonts.ts` embeds Hind Siliguri through fontkit, pdfkit's font engine, which shapes Bengali (conjuncts, reph, vowel reordering).
- Invoice/receipt designs and P4 fee-dues PDF exports use Hind Siliguri for all text.
- Other PDFs keep Helvetica for Latin text. `enableBanglaText(doc)` switches any string that contains Bengali to Hind Siliguri (bold stays bold) and then switches back. It is enabled by the shared letterhead (`drawInstitutionHeader` / `drawLetterhead`), and explicitly in report cards, P1 platform invoices/receipts, and ID cards.
- Report cards print T2 character trait names as "Honesty / সততা" and the band as "Excellent / অসাধারণ".
- Amount in words: South-Asian system (hundred, thousand, lakh, crore) in English ("One Thousand Two Hundred Taka Only") and Bangla ("এক হাজার দুইশত টাকা মাত্র").
- Payment methods always print as words, never codes: Cash/নগদ টাকা, Bank/ব্যাংক, Bank transfer/ব্যাংক ট্রান্সফার, bKash/বিকাশ, Nagad/নগদ, Cheque/চেক, Other/অন্যান্য, online gateways. Unknown future codes are title-cased. The staff drawer and guardian cards use the same English labels, translated in the UI.

### How Bangla rendering was verified
1. Shaping: `fontkit.layout()` (the call pdfkit makes) on the bundled font gives `ক্ষ` → one glyph `bnK_SSA`; `শিক্ষার্থী` → `bnmI bnSHA bnK_SSA bnmAA bnTHA bnmII bnReph.matraii` (i-matra moved before শ, ক্ষ conjunct, reph); `প্রতিষ্ঠান` → `bnP_RA bnmI bnTA bnSS_TTHA bnmAA bnNA`. This is a regression test in `p3-print-logic.test.ts`.
2. Visual: PDFs of a Bangla receipt (A5, Bangla digits), a bilingual 2-copy invoice, an 80 mm receipt, a report card with Bangla traits, a P4 dues export and a Helvetica document using the shim were rendered to PNG with PDFium and checked by eye. Conjuncts, reph and vowel signs were all drawn correctly.

## API (`/api/v1/print-templates`)
| Method | Path | Roles |
|---|---|---|
| GET | `/?docType=` | SUPER_ADMIN, ADMIN, ACCOUNTANT (list incl. the built-in design) |
| GET | `/:id` | same |
| POST / PUT / DELETE | `/`, `/:id` | SUPER_ADMIN, ADMIN |
| POST | `/:id/default`, `/:id/reset`, `/use-built-in` | SUPER_ADMIN, ADMIN |
| POST | `/preview` `{docType, settings, format: model\|pdf, data: latest\|sample}` | SUPER_ADMIN, ADMIN |
| GET | `/invoices/:id/pdf`, `/receipts/:paymentId/pdf` (`?download=1`) | staff + GUARDIAN/STUDENT for their own invoices only (404 otherwise); only staff may pass `templateId` |
| POST | `/invoices/bulk-pdf` `{invoiceIds? or filters, perPage: 1\|2}` | SUPER_ADMIN, ADMIN, ACCOUNTANT (max 500) |
| GET | `/invoices/export?format=xlsx\|csv&status&search&classId&sectionId&period&from&to` | SUPER_ADMIN, ADMIN, ACCOUNTANT (max 20,000) |

The receipt PDF is also served at `GET /api/v1/fees/payments/:paymentId/receipt/pdf` (same handler).

## Data
- `PrintTemplate`: `institutionId`, `docType` (INVOICE/RECEIPT), `name`, `isDefault`, `settings` (JSON), `settingsVersion`, created/updated by. Deleted with the institution.
- `settings` is validated with zod (`printTemplate.settings.ts`) and carries `version`. Stored rows are read with `parseStoredSettings`, which never throws: missing fields take defaults and a corrupt row falls back to the standard design.
- One default per (school, type) is kept by the service inside a transaction. No row means the built-in design.

## Tests
- `backend/tests/p3-print-logic.test.ts`: settings, number words (EN/BN), document model, page counts for every paper size and 2-per-page, scaling, the Bangla shim, conjunct shaping, the dues PDF staying one page, method labels, CSV.
- `backend/tests/p3-print-routes.test.ts`: role matrix, one default per type, preview, guardian own-child-only PDFs, fee receipt URL, bulk PDF, xlsx/csv export.
- `frontend/src/pages/settings/print/__tests__/print-design-logic.test.ts`: self-running (esbuild + node, see the file header).

## Known limits
- Logo and student photo are fetched by URL when the PDF is built. If the file is unreachable, that image is left out and the rest still prints.
- A document taller than its slot is scaled down, but never below 50%. A very long invoice on 80 mm paper makes a taller roll instead.
- Bangla digits apply to amounts, dates, months and roll. IDs, phone numbers and invoice numbers stay in Latin digits.
- The migration's timestamp (2026-10-31) is older than the P4/P5/P2b migrations. `prisma migrate deploy` applies it anyway on databases that already have those. `migrate dev` on an old local database may ask to reset.
