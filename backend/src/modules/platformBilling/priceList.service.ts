// PeopleNIT price list (singleton row "default") + support contact shown on the
// upgrade page and the public pricing section. Super-admin edits it; invoices
// for SLAB billing profiles price through it.
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { BadRequestError } from '../../utils/AppError';
import { DEFAULT_SLABS, validateSlabs, type PriceSlab } from './priceList.logic';
import { writeAudit } from './platformBilling.shared';

export const FREE_PLAN_SLUG = 'free';
export const STANDARD_PLAN_SLUG = 'standard';
const DEFAULT_FREE_CAP = 50;

export interface PriceList {
  slabs: PriceSlab[];
  supportPhone: string | null;
  supportWhatsapp: string | null;
  freeStudentCap: number;
}

function parseStored(raw: unknown): PriceSlab[] {
  try {
    return validateSlabs(raw);
  } catch (e) {
    logger.error('Stored price list is invalid; using the default table', { error: (e as Error).message });
    return DEFAULT_SLABS.map((s) => ({ ...s }));
  }
}

export async function getSlabs(): Promise<PriceSlab[]> {
  const row = await prisma.platformPriceList.findUnique({ where: { id: 'default' }, select: { slabs: true } });
  return row ? parseStored(row.slabs) : DEFAULT_SLABS.map((s) => ({ ...s }));
}

export async function getPriceList(): Promise<PriceList> {
  const [row, free] = await Promise.all([
    prisma.platformPriceList.findUnique({ where: { id: 'default' } }),
    prisma.plan.findUnique({ where: { slug: FREE_PLAN_SLUG }, select: { studentCap: true } }),
  ]);
  return {
    slabs: row ? parseStored(row.slabs) : DEFAULT_SLABS.map((s) => ({ ...s })),
    supportPhone: row?.supportPhone ?? null,
    supportWhatsapp: row?.supportWhatsapp ?? null,
    freeStudentCap: free?.studentCap ?? DEFAULT_FREE_CAP,
  };
}

export async function updatePriceList(
  input: { slabs: unknown; supportPhone?: string | null; supportWhatsapp?: string | null },
  actor: { userId: string; institutionId?: string | null },
): Promise<PriceList> {
  let slabs: PriceSlab[];
  try {
    slabs = validateSlabs(input.slabs);
  } catch (e) {
    throw new BadRequestError((e as Error).message);
  }
  const clean = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null);
  const before = await getPriceList();
  await prisma.platformPriceList.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      slabs: slabs as unknown as object,
      supportPhone: clean(input.supportPhone) ?? null,
      supportWhatsapp: clean(input.supportWhatsapp) ?? null,
      updatedById: actor.userId,
    },
    update: {
      slabs: slabs as unknown as object,
      supportPhone: clean(input.supportPhone),
      supportWhatsapp: clean(input.supportWhatsapp),
      updatedById: actor.userId,
    },
  });
  const after = await getPriceList();
  // Always kept, even when the super-admin has no school (AuditLog needs one).
  logger.info('Platform price list updated', { by: actor.userId, from: before, to: after });
  if (actor.institutionId) {
    await writeAudit(prisma, {
      institutionId: actor.institutionId,
      userId: actor.userId,
      action: 'PLATFORM_PRICE_LIST_UPDATE',
      resource: 'PlatformPriceList',
      resourceId: 'default',
      metadata: { from: before, to: after },
    }).catch((e) => logger.error('Audit write failed (price list)', { error: (e as Error).message }));
  }
  return after;
}
