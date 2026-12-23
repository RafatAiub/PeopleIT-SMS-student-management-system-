import { Prisma } from '@prisma/client';
import { lockKeyTx } from '../../../utils/advisoryLock';
import { normalizeTrxId, type TrxProvider } from './trxFormat';

// =============================================================================
// money-fixes 3: one bKash / Nagad / Rocket TrxID pays for ONE thing.
//
// A TrxID can reach the school's books two ways: a parent's TrxID submission
// (approved by staff) and the fee counter ("bKash personal" + reference). Both
// paths call assertTrxUnused() inside their transaction, after lockTrx(), so
// two staff using the same TrxID at the same moment are serialised and the
// second one sees the first. TrxIDs are compared normalised (no spaces or
// dashes, upper case) and per provider family (bKash = BKASH, BKASH_PERSONAL,
// BKASH_MERCHANT), always inside one school.
// =============================================================================

const METHODS: Record<TrxProvider, string[]> = {
  BKASH: ['BKASH', 'BKASH_PERSONAL', 'BKASH_MERCHANT'],
  NAGAD: ['NAGAD', 'NAGAD_PERSONAL', 'NAGAD_MERCHANT'],
  ROCKET: ['ROCKET', 'ROCKET_PERSONAL'],
};

const LABEL: Record<TrxProvider, string> = { BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket' };

/** The TrxID provider a stored payment method belongs to (null = not a mobile wallet). */
export function trxProviderOfMethod(method: string | null | undefined): TrxProvider | null {
  const m = String(method ?? '').toUpperCase();
  return (Object.keys(METHODS) as TrxProvider[]).find((p) => METHODS[p].includes(m)) ?? null;
}

/** Serialises every use of this TrxID in this school until the transaction ends. Take it before any invoice lock. */
export async function lockTrx(tx: Prisma.TransactionClient, institutionId: string, provider: TrxProvider, trxId: string) {
  await lockKeyTx(tx, `trx:${institutionId}:${provider}:${normalizeTrxId(trxId)}`);
}

const NORM = (col: Prisma.Sql) => Prisma.sql`upper(regexp_replace(coalesce(${col}, ''), '[[:space:]-]+', '', 'g'))`;

/**
 * Where this TrxID is already in use in this school, or null:
 * a COMPLETED payment by the same wallet, or (when `includeSubmissions`) a
 * PENDING / APPROVED parent submission. `exceptSubmissionId` skips the
 * submission being approved right now.
 */
export async function findTrxUse(
  tx: Prisma.TransactionClient,
  institutionId: string,
  provider: TrxProvider,
  trxId: string,
  opts: { includeSubmissions: boolean; exceptSubmissionId?: string },
): Promise<'payment' | 'submission' | null> {
  const norm = normalizeTrxId(trxId);
  if (!norm) return null;
  const pay = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT p.id FROM "Payment" p JOIN "Invoice" i ON i.id = p."invoiceId"
    WHERE i."institutionId" = ${institutionId} AND p.status = 'COMPLETED'
      AND upper(p.method) IN (${Prisma.join(METHODS[provider])})
      AND ${NORM(Prisma.sql`p."transactionRef"`)} = ${norm}
    LIMIT 1`;
  if (pay.length) return 'payment';
  if (!opts.includeSubmissions) return null;
  const sub = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT s.id FROM "StudentFeeSubmission" s
    WHERE s."institutionId" = ${institutionId} AND s.status IN ('PENDING', 'APPROVED')
      AND s.provider::text = ${provider}
      AND ${NORM(Prisma.sql`s."trxId"`)} = ${norm}
      ${opts.exceptSubmissionId ? Prisma.sql`AND s.id <> ${opts.exceptSubmissionId}` : Prisma.empty}
    LIMIT 1`;
  return sub.length ? 'submission' : null;
}

export function trxInUseMessage(provider: TrxProvider, trxId: string, where: 'payment' | 'submission'): string {
  return where === 'payment'
    ? `${LABEL[provider]} TrxID ${normalizeTrxId(trxId)} has already been used for a payment. One TrxID can pay only once. Check the ${LABEL[provider]} statement`
    : `${LABEL[provider]} TrxID ${normalizeTrxId(trxId)} was already sent in by the family. Approve that submission instead of recording it again`;
}
