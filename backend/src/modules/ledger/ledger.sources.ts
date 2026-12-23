import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { addDays, dbDay, localDay, toPaisa, type SourceRow } from './ledger.logic';

// =============================================================================
// T8 ledger — the read model. Reads each money table and normalises its rows
// to SourceRow. Nothing is copied: the ledger is always computed from the
// source tables, plus the manual LedgerEntry rows.
//
// What counts (cash basis, in the school's time zone):
//  - Fee payments: status COMPLETED, plus REVERSED ones that have a
//    PaymentReversal record (the reversal is a separate contra row on the day
//    it happened, so closed months never change). Demo/test gateway payments
//    (FeePaymentTransaction.isDemo / FamilyPayment.isDemo) are excluded.
//  - Fee refunds: only OVERPAYMENT refunds — a refund of a reversed payment
//    is already netted by its reversal row. A reversal of a payment whose
//    overpayment was already refunded is reduced by that refund
//    (money-fixes 6), so ledger cash out = the cash that really went out.
//  - Donations: PAID (and REFUNDED ones on their paid day, with a contra row
//    on the refund day). Demo donations excluded. Fund payouts are expenses.
//  - Payroll: PayrollRecord status PAID with paidAt.
//  - SMS credit packs the school bought (status SUCCESS, not demo) — a school
//    expense. PeopleNIT's own money (platform invoices/payments, the SMS
//    wallet ledger) is NOT the school's and is never read here.
//  - Inventory purchase records (stock bought from vendors).
//  - Manual LedgerEntry rows: APPROVED and not deleted.
// =============================================================================

type Raw = {
  sourceId: string;
  at: Date;
  method: string | null;
  paisa: bigint | number;
  branchId: string | null;
  party: string | null;
  reference: string | null;
  description: string | null;
};

export interface FetchRange {
  /** Inclusive YYYY-MM-DD; omit for "from the beginning". */
  from?: string;
  /** Inclusive YYYY-MM-DD. */
  to: string;
}

/** Wide UTC window around the local-day range; exact day filter happens in JS. */
function window(col: Prisma.Sql, r: FetchRange): Prisma.Sql {
  const hi = new Date(`${addDays(r.to, 2)}T00:00:00Z`);
  if (!r.from) return Prisma.sql`${col} < ${hi}`;
  const lo = new Date(`${addDays(r.from, -2)}T00:00:00Z`);
  return Prisma.sql`${col} >= ${lo} AND ${col} < ${hi}`;
}

function rows(raw: Raw[], tz: string, base: Omit<SourceRow, 'sourceId' | 'date' | 'at' | 'method' | 'amount' | 'party' | 'reference' | 'description' | 'branchId'>, r: FetchRange): SourceRow[] {
  const out: SourceRow[] = [];
  for (const x of raw) {
    const at = new Date(x.at);
    const date = localDay(at, tz);
    if (date > r.to || (r.from && date < r.from)) continue;
    const amount = Number(x.paisa); // already paisa (int8) from SQL
    if (amount <= 0) continue;
    out.push({ ...base, sourceId: x.sourceId, date, at: at.toISOString(), method: x.method, amount, party: x.party || null, reference: x.reference || null, description: x.description || null, branchId: x.branchId ?? null });
  }
  return out;
}

const studentName = Prisma.sql`NULLIF(TRIM(CONCAT(s."firstName", ' ', s."lastName")), '')`;
const NOT_DEMO = Prisma.sql`COALESCE(f."isDemo", false) = false AND COALESCE(fp."isDemo", false) = false`;
const DEMO_JOINS = Prisma.sql`
  LEFT JOIN "FeePaymentTransaction" f ON f."paymentId" = p.id
  LEFT JOIN "FamilyPaymentAllocation" fa ON fa."paymentId" = p.id
  LEFT JOIN "FamilyPayment" fp ON fp.id = fa."familyPaymentId"`;

export async function fetchSourceRows(institutionId: string, tz: string, r: FetchRange): Promise<SourceRow[]> {
  const [fees, reversals, refunds, donations, donationRefunds, payouts, payroll, sms, purchases] = await Promise.all([
    prisma.$queryRaw<Raw[]>`
      SELECT p.id AS "sourceId", p."paidAt" AS at, p.method AS method, ROUND(p.amount * 100)::int8 AS paisa,
             s."branchId" AS "branchId", ${studentName} AS party, COALESCE(p."receiptNo", i."invoiceNo") AS reference,
             i."invoiceNo" AS description
      FROM "Payment" p
      JOIN "Invoice" i ON i.id = p."invoiceId"
      LEFT JOIN "Student" s ON s.id = i."studentId"
      ${DEMO_JOINS}
      WHERE i."institutionId" = ${institutionId}
        AND (p.status = 'COMPLETED' OR (p.status = 'REVERSED' AND EXISTS (SELECT 1 FROM "PaymentReversal" pr WHERE pr."paymentId" = p.id)))
        AND ${NOT_DEMO} AND ${window(Prisma.sql`p."paidAt"`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT rv.id AS "sourceId", rv."createdAt" AS at, p.method AS method,
             -- money-fixes 6: an overpayment refund made before the reversal
             -- already took that cash out (FEE_REFUND row); the reversal only
             -- returns what is left, or it would be counted twice.
             (ROUND(rv.amount * 100) - COALESCE((
               SELECT ROUND(SUM(ofr.amount) * 100) FROM "FeeRefund" ofr
               WHERE ofr."paymentId" = p.id AND ofr."institutionId" = ${institutionId} AND ofr.source = 'OVERPAYMENT'
             ), 0))::int8 AS paisa,
             s."branchId" AS "branchId", ${studentName} AS party, COALESCE(p."receiptNo", i."invoiceNo") AS reference,
             rv.reason AS description
      FROM "PaymentReversal" rv
      JOIN "Payment" p ON p.id = rv."paymentId"
      JOIN "Invoice" i ON i.id = p."invoiceId"
      LEFT JOIN "Student" s ON s.id = i."studentId"
      ${DEMO_JOINS}
      WHERE rv."institutionId" = ${institutionId} AND i."institutionId" = ${institutionId}
        AND ${NOT_DEMO} AND ${window(Prisma.sql`rv."createdAt"`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT fr.id AS "sourceId", fr."createdAt" AS at, fr.method AS method, ROUND(fr.amount * 100)::int8 AS paisa,
             s."branchId" AS "branchId", ${studentName} AS party, fr.reference AS reference, fr.reason AS description
      FROM "FeeRefund" fr
      LEFT JOIN "Student" s ON s.id = fr."studentId"
      WHERE fr."institutionId" = ${institutionId} AND fr.source = 'OVERPAYMENT' AND ${window(Prisma.sql`fr."createdAt"`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT d.id AS "sourceId", d."paidAt" AS at, d.method::text AS method, ROUND(d.amount * 100)::int8 AS paisa,
             NULL::text AS "branchId", CASE WHEN d.anonymous THEN 'Anonymous' ELSE d."donorName" END AS party,
             COALESCE(d."receiptNo", d.reference) AS reference, df.name AS description
      FROM "Donation" d JOIN "DonationFund" df ON df.id = d."fundId"
      WHERE d."institutionId" = ${institutionId} AND d.status IN ('PAID', 'REFUNDED') AND d."paidAt" IS NOT NULL
        AND d."isDemo" = false AND ${window(Prisma.sql`d."paidAt"`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT d.id AS "sourceId", d."refundedAt" AS at, d.method::text AS method, ROUND(d.amount * 100)::int8 AS paisa,
             NULL::text AS "branchId", CASE WHEN d.anonymous THEN 'Anonymous' ELSE d."donorName" END AS party,
             COALESCE(d."receiptNo", d.reference) AS reference, d."refundReason" AS description
      FROM "Donation" d
      WHERE d."institutionId" = ${institutionId} AND d.status = 'REFUNDED' AND d."paidAt" IS NOT NULL AND d."refundedAt" IS NOT NULL
        AND d."isDemo" = false AND ${window(Prisma.sql`d."refundedAt"`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT dd.id AS "sourceId", dd.date AS at, NULL::text AS method, ROUND(dd.amount * 100)::int8 AS paisa,
             NULL::text AS "branchId", dd."paidTo" AS party, NULL::text AS reference,
             CONCAT(df.name, COALESCE(' — ' || dd.purpose, '')) AS description
      FROM "DonationDisbursement" dd JOIN "DonationFund" df ON df.id = dd."fundId"
      WHERE dd."institutionId" = ${institutionId} AND ${window(Prisma.sql`dd.date`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT pr.id AS "sourceId", pr."paidAt" AS at, pr."paymentMethod" AS method, ROUND(pr."netAmount" * 100)::int8 AS paisa,
             NULL::text AS "branchId", NULLIF(TRIM(CONCAT(u."firstName", ' ', u."lastName")), '') AS party,
             pr."payslipNo" AS reference, pr."payPeriod" AS description
      FROM "PayrollRecord" pr
      JOIN "StaffProfile" sp ON sp.id = pr."staffId"
      LEFT JOIN "User" u ON u.id = sp."userId"
      WHERE pr."institutionId" = ${institutionId} AND pr.status = 'PAID' AND pr."paidAt" IS NOT NULL
        AND ${window(Prisma.sql`pr."paidAt"`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT sc.id AS "sourceId", sc."paidAt" AS at, sc.method::text AS method, ROUND(sc.amount * 100)::int8 AS paisa,
             NULL::text AS "branchId", 'PeopleNIT SMS' AS party, COALESCE(sc."receiptNumber", sc.reference) AS reference,
             CONCAT(sc.units::text, ' SMS credits') AS description
      FROM "SmsCreditPurchase" sc
      WHERE sc."institutionId" = ${institutionId} AND sc.status = 'SUCCESS' AND sc."isDemo" = false AND sc."paidAt" IS NOT NULL
        AND ${window(Prisma.sql`sc."paidAt"`, r)}`,
    prisma.$queryRaw<Raw[]>`
      SELECT pu.id AS "sourceId", pu.date AS at, NULL::text AS method, ROUND(pu."totalAmount" * 100)::int8 AS paisa,
             NULL::text AS "branchId", pu.vendor AS party, pu."invoiceNo" AS reference, pu.note AS description
      FROM "PurchaseRecord" pu
      WHERE pu."institutionId" = ${institutionId} AND ${window(Prisma.sql`pu.date`, r)}`,
  ]);

  return [
    ...rows(fees, tz, { source: 'FEE_PAYMENT', direction: 'IN', type: 'INCOME', categoryKey: 'sys:fees' }, r),
    ...rows(reversals, tz, { source: 'FEE_REVERSAL', direction: 'OUT', type: 'INCOME', categoryKey: 'sys:fees' }, r),
    ...rows(refunds, tz, { source: 'FEE_REFUND', direction: 'OUT', type: 'INCOME', categoryKey: 'sys:fees' }, r),
    ...rows(donations, tz, { source: 'DONATION', direction: 'IN', type: 'INCOME', categoryKey: 'sys:donations' }, r),
    ...rows(donationRefunds, tz, { source: 'DONATION_REFUND', direction: 'OUT', type: 'INCOME', categoryKey: 'sys:donations' }, r),
    ...rows(payouts, tz, { source: 'DONATION_PAYOUT', direction: 'OUT', type: 'EXPENSE', categoryKey: 'sys:fund-payouts' }, r),
    ...rows(payroll, tz, { source: 'PAYROLL', direction: 'OUT', type: 'EXPENSE', categoryKey: 'sys:salaries' }, r),
    ...rows(sms, tz, { source: 'SMS_PURCHASE', direction: 'OUT', type: 'EXPENSE', categoryKey: 'sys:sms' }, r),
    ...rows(purchases, tz, { source: 'PURCHASE', direction: 'OUT', type: 'EXPENSE', categoryKey: 'sys:purchases' }, r),
  ];
}

/** Manual entries (APPROVED, not deleted) as source rows; a transfer is two rows. */
export async function fetchManualRows(institutionId: string, r: FetchRange): Promise<SourceRow[]> {
  const entries = await prisma.ledgerEntry.findMany({
    where: {
      institutionId,
      status: 'APPROVED',
      deletedAt: null,
      date: { lte: new Date(`${r.to}T00:00:00Z`), ...(r.from ? { gte: new Date(`${r.from}T00:00:00Z`) } : {}) },
    },
    include: { category: { select: { name: true, nameBn: true } } },
  });
  const out: SourceRow[] = [];
  for (const e of entries) {
    const date = dbDay(e.date)!;
    const base = {
      sourceId: e.id,
      entryId: e.id,
      date,
      at: e.createdAt.toISOString(),
      method: null,
      amount: toPaisa(e.amount),
      party: e.party,
      reference: e.reference,
      description: e.note,
      branchId: e.branchId,
    };
    if (e.kind === 'TRANSFER') {
      out.push({ ...base, source: 'TRANSFER', type: 'TRANSFER', direction: 'OUT', accountId: e.accountId, categoryKey: 'sys:transfer' });
      if (e.toAccountId) out.push({ ...base, source: 'TRANSFER', type: 'TRANSFER', direction: 'IN', accountId: e.toAccountId, categoryKey: 'sys:transfer' });
    } else {
      out.push({
        ...base,
        source: 'MANUAL',
        type: e.kind,
        direction: e.kind === 'INCOME' ? 'IN' : 'OUT',
        accountId: e.accountId,
        categoryKey: e.categoryId ?? 'sys:uncategorised',
        categoryName: e.category?.name ?? null,
        categoryNameBn: e.category?.nameBn ?? null,
      });
    }
  }
  return out;
}
