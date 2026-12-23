import { Prisma, type LedgerEntry } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/AppError';
import { institutionTz } from '../fee-dues/dues.sql';
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_CATEGORIES,
  SYSTEM_CATEGORIES,
  addDays,
  assignAccounts,
  balancesAt,
  cashBook,
  dbDay,
  filterRows,
  fromPaisa,
  incomeVsExpense,
  isLocked,
  localDay,
  monthsBetween,
  normaliseMethod,
  signed,
  sortRows,
  statement,
  toPaisa,
  type AccountLite,
  type LedgerRow,
  type RowFilter,
} from './ledger.logic';
import { fetchManualRows, fetchSourceRows } from './ledger.sources';

// =============================================================================
// T8 General ledger — service. Every query is scoped by institutionId.
// Roles: ADMIN / ACCOUNTANT (and a SUPER_ADMIN in a support session). Admin-
// only: settings (approval, lock), approve/reject, and entries before the lock.
// =============================================================================

export interface LedgerCtx {
  institutionId: string;
  userId: string;
  role: string;
}

export const isAdminRole = (role: string) => role === 'ADMIN' || role === 'SUPER_ADMIN';

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

async function audit(ctx: LedgerCtx, action: string, resourceId: string, metadata: Record<string, unknown>) {
  await prisma.auditLog
    .create({ data: { institutionId: ctx.institutionId, userId: ctx.userId, action, resource: 'ledger', resourceId, metadata: metadata as Prisma.InputJsonValue } })
    .catch(() => undefined);
}

// ── Setup ─────────────────────────────────────────────────────────────────

/** Seeds the default accounts and categories the first time a school opens the ledger. */
export async function ensureSetup(institutionId: string): Promise<void> {
  const [accounts, categories] = await Promise.all([
    prisma.ledgerAccount.count({ where: { institutionId } }),
    prisma.ledgerCategory.count({ where: { institutionId } }),
  ]);
  if (!accounts) {
    await prisma.ledgerAccount.createMany({
      data: DEFAULT_ACCOUNTS.map((a, i) => ({ institutionId, name: a.name, nameBn: a.nameBn, type: a.type, provider: a.provider ?? null, methods: a.methods, sortOrder: i })),
      skipDuplicates: true,
    });
  }
  if (!categories) {
    await prisma.ledgerCategory.createMany({
      data: DEFAULT_CATEGORIES.map((c, i) => ({ institutionId, type: c.type, name: c.name, nameBn: c.nameBn, sortOrder: i })),
      skipDuplicates: true,
    });
  }
}

async function loadAccounts(institutionId: string) {
  await ensureSetup(institutionId);
  return prisma.ledgerAccount.findMany({ where: { institutionId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
}

const lite = (a: { id: string; name: string; nameBn: string | null; methods: string[]; openingBalance: Prisma.Decimal; openingDate: Date | null; isActive: boolean }): AccountLite => ({
  id: a.id,
  name: a.name,
  nameBn: a.nameBn,
  methods: a.methods,
  openingBalance: toPaisa(a.openingBalance),
  openingDate: dbDay(a.openingDate),
  isActive: a.isActive,
});

export async function getSettings(institutionId: string) {
  const [row, accounts] = await Promise.all([prisma.ledgerSettings.findUnique({ where: { institutionId } }), loadAccounts(institutionId)]);
  const valid = row?.defaultAccountId && accounts.some((a) => a.id === row.defaultAccountId) ? row.defaultAccountId : null;
  const fallback = accounts.find((a) => a.type === 'CASH' && a.isActive) ?? accounts.find((a) => a.isActive) ?? accounts[0];
  return {
    requireExpenseApproval: row?.requireExpenseApproval ?? false,
    lockBeforeDate: dbDay(row?.lockBeforeDate ?? null),
    defaultAccountId: valid ?? fallback?.id ?? null,
  };
}

export async function updateSettings(ctx: LedgerCtx, body: { requireExpenseApproval?: boolean; lockBeforeDate?: string | null; defaultAccountId?: string | null }) {
  if (body.defaultAccountId) {
    const acc = await prisma.ledgerAccount.findFirst({ where: { id: body.defaultAccountId, institutionId: ctx.institutionId } });
    if (!acc) throw new BadRequestError('Unknown account');
  }
  const data = {
    ...(body.requireExpenseApproval !== undefined ? { requireExpenseApproval: body.requireExpenseApproval } : {}),
    ...(body.lockBeforeDate !== undefined ? { lockBeforeDate: body.lockBeforeDate ? toDate(body.lockBeforeDate) : null } : {}),
    ...(body.defaultAccountId !== undefined ? { defaultAccountId: body.defaultAccountId } : {}),
    updatedById: ctx.userId,
  };
  await prisma.ledgerSettings.upsert({ where: { institutionId: ctx.institutionId }, create: { institutionId: ctx.institutionId, ...data }, update: data });
  await audit(ctx, 'LEDGER_SETTINGS_UPDATE', ctx.institutionId, body);
  return getSettings(ctx.institutionId);
}

// ── Rows (the read model) ─────────────────────────────────────────────────

async function context(institutionId: string) {
  const [inst, accounts, settings] = await Promise.all([institutionTz(institutionId), loadAccounts(institutionId), getSettings(institutionId)]);
  return { inst, tz: inst.tz, accounts, lites: accounts.map(lite), settings, today: localDay(new Date(), inst.tz) };
}

/** All ledger rows up to `to` (from `from` when given), with accounts assigned. */
export async function ledgerRows(institutionId: string, range: { from?: string; to: string }, pre?: Awaited<ReturnType<typeof context>>) {
  const c = pre ?? (await context(institutionId));
  const [src, manual] = await Promise.all([fetchSourceRows(institutionId, c.tz, range), fetchManualRows(institutionId, range)]);
  const rows = assignAccounts([...src, ...manual], c.lites, c.settings.defaultAccountId ?? '');
  return { rows: sortRows(rows), c };
}

function defaultRange(today: string, q: { from?: string; to?: string }) {
  const to = q.to ?? today;
  const from = q.from ?? `${to.slice(0, 7)}-01`;
  if (from > to) throw new BadRequestError('“From” must be on or before “To”');
  if (monthsBetween(from, to).length > 120) throw new BadRequestError('Choose a range of at most 10 years');
  return { from, to };
}

// ── Accounts ──────────────────────────────────────────────────────────────

export async function listAccounts(ctx: LedgerCtx) {
  const c = await context(ctx.institutionId);
  const { rows } = await ledgerRows(ctx.institutionId, { to: c.today }, c);
  const bal = balancesAt(rows, c.lites, { asOf: c.today });
  const used = await prisma.ledgerEntry.groupBy({ by: ['accountId'], where: { institutionId: ctx.institutionId }, _count: true });
  const usedSet = new Set(used.map((u) => u.accountId));
  return c.accounts.map((a) => ({
    ...a,
    openingBalance: Number(a.openingBalance),
    openingDate: dbDay(a.openingDate),
    balance: fromPaisa(bal.get(a.id) ?? 0),
    isDefault: a.id === c.settings.defaultAccountId,
    hasEntries: usedSet.has(a.id),
  }));
}

async function checkMethods(institutionId: string, methods: string[] | undefined, exceptId?: string): Promise<string[] | undefined> {
  if (!methods) return undefined;
  const norm = [...new Set(methods.map((m) => normaliseMethod(m)).filter((m): m is string => !!m))];
  const others = await prisma.ledgerAccount.findMany({ where: { institutionId, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { name: true, methods: true } });
  for (const m of norm) {
    const clash = others.find((o) => o.methods.map(normaliseMethod).includes(m));
    if (clash) throw new ConflictError(`Payment method ${m} already goes to “${clash.name}”`);
  }
  return norm;
}

type AccountBody = {
  name?: string;
  nameBn?: string | null;
  type?: 'CASH' | 'BANK' | 'MOBILE_WALLET' | 'ONLINE' | 'OTHER';
  provider?: string | null;
  walletKind?: 'PERSONAL' | 'MERCHANT' | null;
  accountNumber?: string | null;
  methods?: string[];
  openingBalance?: number;
  openingDate?: string | null;
  isActive?: boolean;
  sortOrder?: number;
};

function accountData(b: AccountBody) {
  return {
    ...(b.name !== undefined ? { name: b.name } : {}),
    ...(b.nameBn !== undefined ? { nameBn: b.nameBn } : {}),
    ...(b.type !== undefined ? { type: b.type } : {}),
    ...(b.provider !== undefined ? { provider: b.provider } : {}),
    ...(b.walletKind !== undefined ? { walletKind: b.walletKind } : {}),
    ...(b.accountNumber !== undefined ? { accountNumber: b.accountNumber } : {}),
    ...(b.openingBalance !== undefined ? { openingBalance: new Prisma.Decimal(fromPaisa(toPaisa(b.openingBalance))) } : {}),
    ...(b.openingDate !== undefined ? { openingDate: b.openingDate ? toDate(b.openingDate) : null } : {}),
    ...(b.isActive !== undefined ? { isActive: b.isActive } : {}),
    ...(b.sortOrder !== undefined ? { sortOrder: b.sortOrder } : {}),
  };
}

const uniqueName = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

export async function createAccount(ctx: LedgerCtx, body: AccountBody & { name: string; type: AccountBody['type'] & string }) {
  await ensureSetup(ctx.institutionId);
  const methods = (await checkMethods(ctx.institutionId, body.methods)) ?? [];
  try {
    const a = await prisma.ledgerAccount.create({ data: { institutionId: ctx.institutionId, ...accountData(body), name: body.name, type: body.type, methods } });
    await audit(ctx, 'LEDGER_ACCOUNT_CREATE', a.id, { after: body });
    return a;
  } catch (e) {
    if (uniqueName(e)) throw new ConflictError('An account with this name already exists');
    throw e;
  }
}

export async function updateAccount(ctx: LedgerCtx, id: string, body: AccountBody) {
  const before = await prisma.ledgerAccount.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!before) throw new NotFoundError('Account not found');
  // Opening balance moves every report — admin only once a lock is set.
  if ((body.openingBalance !== undefined || body.openingDate !== undefined) && !isAdminRole(ctx.role)) {
    const s = await getSettings(ctx.institutionId);
    if (s.lockBeforeDate) throw new ForbiddenError('The books are locked. Only an admin can change opening balances');
  }
  const methods = await checkMethods(ctx.institutionId, body.methods, id);
  try {
    const a = await prisma.ledgerAccount.update({ where: { id }, data: { ...accountData(body), ...(methods ? { methods } : {}) } });
    await audit(ctx, 'LEDGER_ACCOUNT_UPDATE', id, { before: { ...before, openingBalance: Number(before.openingBalance) }, after: body });
    return a;
  } catch (e) {
    if (uniqueName(e)) throw new ConflictError('An account with this name already exists');
    throw e;
  }
}

export async function deleteAccount(ctx: LedgerCtx, id: string) {
  const acc = await prisma.ledgerAccount.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!acc) throw new NotFoundError('Account not found');
  const used = await prisma.ledgerEntry.count({ where: { OR: [{ accountId: id }, { toAccountId: id }] } });
  const s = await getSettings(ctx.institutionId);
  if (used || acc.methods.length || s.defaultAccountId === id) {
    // Has history or receives payments: keep it, just switch it off.
    if (used || s.defaultAccountId === id) {
      throw new ConflictError('This account has entries or is the default account. Make it inactive instead');
    }
    throw new ConflictError('Payments are routed to this account. Move its payment methods to another account first');
  }
  await prisma.ledgerAccount.delete({ where: { id } });
  await audit(ctx, 'LEDGER_ACCOUNT_DELETE', id, { before: { name: acc.name } });
  return { id };
}

// ── Categories ────────────────────────────────────────────────────────────

export async function listCategories(ctx: LedgerCtx) {
  await ensureSetup(ctx.institutionId);
  const [cats, used] = await Promise.all([
    prisma.ledgerCategory.findMany({ where: { institutionId: ctx.institutionId }, orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.ledgerEntry.groupBy({ by: ['categoryId'], where: { institutionId: ctx.institutionId, categoryId: { not: null } }, _count: true }),
  ]);
  const counts = new Map(used.map((u) => [u.categoryId, u._count]));
  return {
    categories: cats.map((c) => ({ ...c, entryCount: counts.get(c.id) ?? 0 })),
    system: Object.entries(SYSTEM_CATEGORIES).map(([key, v]) => ({ key, ...v })),
  };
}

export async function createCategory(ctx: LedgerCtx, body: { type: 'INCOME' | 'EXPENSE'; name: string; nameBn?: string | null; isActive?: boolean; sortOrder?: number }) {
  try {
    const c = await prisma.ledgerCategory.create({ data: { institutionId: ctx.institutionId, type: body.type, name: body.name, nameBn: body.nameBn ?? null, isActive: body.isActive ?? true, sortOrder: body.sortOrder ?? 100 } });
    await audit(ctx, 'LEDGER_CATEGORY_CREATE', c.id, { after: body });
    return c;
  } catch (e) {
    if (uniqueName(e)) throw new ConflictError('A category with this name already exists');
    throw e;
  }
}

export async function updateCategory(ctx: LedgerCtx, id: string, body: { name?: string; nameBn?: string | null; isActive?: boolean; sortOrder?: number }) {
  const before = await prisma.ledgerCategory.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!before) throw new NotFoundError('Category not found');
  try {
    const c = await prisma.ledgerCategory.update({ where: { id }, data: body });
    await audit(ctx, 'LEDGER_CATEGORY_UPDATE', id, { before, after: body });
    return c;
  } catch (e) {
    if (uniqueName(e)) throw new ConflictError('A category with this name already exists');
    throw e;
  }
}

export async function deleteCategory(ctx: LedgerCtx, id: string) {
  const c = await prisma.ledgerCategory.findFirst({ where: { id, institutionId: ctx.institutionId } });
  if (!c) throw new NotFoundError('Category not found');
  const used = await prisma.ledgerEntry.count({ where: { categoryId: id } });
  if (used) throw new ConflictError('This category has entries. Make it inactive instead');
  await prisma.ledgerCategory.delete({ where: { id } });
  await audit(ctx, 'LEDGER_CATEGORY_DELETE', id, { before: { name: c.name, type: c.type } });
  return { id };
}

// ── Manual entries ────────────────────────────────────────────────────────

const ENTRY_INCLUDE = {
  account: { select: { id: true, name: true, nameBn: true } },
  toAccount: { select: { id: true, name: true, nameBn: true } },
  category: { select: { id: true, name: true, nameBn: true, type: true } },
} as const;

type EntryWithRels = Prisma.LedgerEntryGetPayload<{ include: typeof ENTRY_INCLUDE }>;

function entryOut(e: EntryWithRels, lockBeforeDate: string | null, isAdmin: boolean) {
  const date = dbDay(e.date)!;
  return { ...e, date, amount: Number(e.amount), locked: isLocked(date, lockBeforeDate, isAdmin) };
}

function snapshot(e: LedgerEntry) {
  return { kind: e.kind, status: e.status, date: dbDay(e.date), amount: Number(e.amount), accountId: e.accountId, toAccountId: e.toAccountId, categoryId: e.categoryId, branchId: e.branchId, party: e.party, reference: e.reference, attachmentUrl: e.attachmentUrl, note: e.note };
}

export async function listEntries(ctx: LedgerCtx, q: { kind?: 'INCOME' | 'EXPENSE' | 'TRANSFER'; status?: 'PENDING' | 'APPROVED' | 'REJECTED'; deleted?: 'true' | 'false'; from?: string; to?: string; categoryId?: string; accountId?: string; search?: string; page?: number; pageSize?: number }) {
  const s = await getSettings(ctx.institutionId);
  const page = q.page ?? 1;
  const pageSize = q.pageSize ?? 25;
  const where: Prisma.LedgerEntryWhereInput = {
    institutionId: ctx.institutionId,
    deletedAt: q.deleted === 'true' ? { not: null } : null,
    ...(q.kind ? { kind: q.kind } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.categoryId ? { categoryId: q.categoryId } : {}),
    ...(q.accountId ? { OR: [{ accountId: q.accountId }, { toAccountId: q.accountId }] } : {}),
    ...(q.from || q.to ? { date: { ...(q.from ? { gte: toDate(q.from) } : {}), ...(q.to ? { lte: toDate(q.to) } : {}) } } : {}),
    ...(q.search
      ? { AND: [{ OR: [{ party: { contains: q.search, mode: 'insensitive' } }, { reference: { contains: q.search, mode: 'insensitive' } }, { note: { contains: q.search, mode: 'insensitive' } }] }] }
      : {}),
  };
  const [items, total, agg] = await Promise.all([
    prisma.ledgerEntry.findMany({ where, include: ENTRY_INCLUDE, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.ledgerEntry.count({ where }),
    prisma.ledgerEntry.aggregate({ where, _sum: { amount: true } }),
  ]);
  const admin = isAdminRole(ctx.role);
  return { items: items.map((e) => entryOut(e, s.lockBeforeDate, admin)), total, sum: Number(agg._sum.amount ?? 0) };
}

async function validateRefs(ctx: LedgerCtx, d: { kind: string; accountId: string; toAccountId?: string | null; categoryId?: string | null; branchId?: string | null }) {
  const ids = [d.accountId, ...(d.kind === 'TRANSFER' && d.toAccountId ? [d.toAccountId] : [])];
  const accs = await prisma.ledgerAccount.findMany({ where: { institutionId: ctx.institutionId, id: { in: ids } } });
  if (accs.length !== new Set(ids).size) throw new BadRequestError('Unknown account');
  if (accs.some((a) => !a.isActive)) throw new BadRequestError('That account is inactive');
  if (d.kind === 'TRANSFER') {
    if (!d.toAccountId) throw new BadRequestError('Choose the account the money went to');
    if (d.toAccountId === d.accountId) throw new BadRequestError('Choose two different accounts');
  } else {
    if (!d.categoryId) throw new BadRequestError('Choose a category');
    const cat = await prisma.ledgerCategory.findFirst({ where: { id: d.categoryId, institutionId: ctx.institutionId } });
    if (!cat) throw new BadRequestError('Unknown category');
    if (cat.type !== d.kind) throw new BadRequestError(d.kind === 'INCOME' ? 'Choose an income category' : 'Choose an expense category');
  }
  if (d.branchId) {
    const b = await prisma.branch.findFirst({ where: { id: d.branchId, institutionId: ctx.institutionId } });
    if (!b) throw new BadRequestError('Unknown branch');
  }
}

function assertUnlocked(ctx: LedgerCtx, day: string, lockBeforeDate: string | null) {
  if (isLocked(day, lockBeforeDate, isAdminRole(ctx.role))) {
    throw new ForbiddenError(`The books are locked before ${lockBeforeDate}. Ask an admin`);
  }
}

type EntryBody = {
  kind: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  date: string;
  amount: number;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  branchId?: string | null;
  party?: string | null;
  reference?: string | null;
  attachmentUrl?: string | null;
  note?: string | null;
};

export async function createEntry(ctx: LedgerCtx, b: EntryBody) {
  const s = await getSettings(ctx.institutionId);
  assertUnlocked(ctx, b.date, s.lockBeforeDate);
  await validateRefs(ctx, b);
  const admin = isAdminRole(ctx.role);
  const pending = b.kind === 'EXPENSE' && s.requireExpenseApproval && !admin;
  const e = await prisma.ledgerEntry.create({
    data: {
      institutionId: ctx.institutionId,
      kind: b.kind,
      status: pending ? 'PENDING' : 'APPROVED',
      date: toDate(b.date),
      amount: new Prisma.Decimal(fromPaisa(toPaisa(b.amount))),
      accountId: b.accountId,
      toAccountId: b.kind === 'TRANSFER' ? b.toAccountId ?? null : null,
      categoryId: b.kind === 'TRANSFER' ? null : b.categoryId ?? null,
      branchId: b.branchId ?? null,
      party: b.party ?? null,
      reference: b.reference ?? null,
      attachmentUrl: b.attachmentUrl ?? null,
      note: b.note ?? null,
      createdById: ctx.userId,
      ...(pending ? {} : { approvedById: ctx.userId, approvedAt: new Date() }),
    },
    include: ENTRY_INCLUDE,
  });
  await audit(ctx, 'LEDGER_ENTRY_CREATE', e.id, { after: snapshot(e) });
  return entryOut(e, s.lockBeforeDate, admin);
}

async function findEntry(ctx: LedgerCtx, id: string, deleted = false) {
  const e = await prisma.ledgerEntry.findFirst({ where: { id, institutionId: ctx.institutionId, deletedAt: deleted ? { not: null } : null } });
  if (!e) throw new NotFoundError('Entry not found');
  return e;
}

/**
 * money-fixes 15: an entry another module posted (today: "Tutor pay" when a
 * tutor payout is marked paid) belongs to that record. Editing or deleting it
 * here would leave the payout PAID with no expense, so it is refused (409).
 */
async function assertNotLinked(ctx: LedgerCtx, id: string) {
  const payout = await prisma.tutorPayout.findFirst({ where: { institutionId: ctx.institutionId, ledgerEntryId: id }, select: { month: true } });
  if (payout) {
    throw new ConflictError(`This entry was posted when the ${payout.month} tutor payout was marked paid. It can't be changed or deleted here`);
  }
}

export async function updateEntry(ctx: LedgerCtx, id: string, b: Partial<Omit<EntryBody, 'kind'>>) {
  const s = await getSettings(ctx.institutionId);
  const before = await findEntry(ctx, id);
  await assertNotLinked(ctx, id);
  const admin = isAdminRole(ctx.role);
  assertUnlocked(ctx, dbDay(before.date)!, s.lockBeforeDate);
  if (b.date) assertUnlocked(ctx, b.date, s.lockBeforeDate);
  const merged = {
    kind: before.kind,
    accountId: b.accountId ?? before.accountId,
    toAccountId: b.toAccountId !== undefined ? b.toAccountId : before.toAccountId,
    categoryId: b.categoryId !== undefined ? b.categoryId : before.categoryId,
    branchId: b.branchId !== undefined ? b.branchId : before.branchId,
  };
  await validateRefs(ctx, merged);
  // A non-admin edit of an expense goes back for approval when approval is on.
  const repend = before.kind === 'EXPENSE' && s.requireExpenseApproval && !admin;
  const e = await prisma.ledgerEntry.update({
    where: { id },
    data: {
      ...(b.date ? { date: toDate(b.date) } : {}),
      ...(b.amount !== undefined ? { amount: new Prisma.Decimal(fromPaisa(toPaisa(b.amount))) } : {}),
      accountId: merged.accountId,
      toAccountId: before.kind === 'TRANSFER' ? merged.toAccountId : null,
      categoryId: before.kind === 'TRANSFER' ? null : merged.categoryId,
      branchId: merged.branchId,
      ...(b.party !== undefined ? { party: b.party } : {}),
      ...(b.reference !== undefined ? { reference: b.reference } : {}),
      ...(b.attachmentUrl !== undefined ? { attachmentUrl: b.attachmentUrl } : {}),
      ...(b.note !== undefined ? { note: b.note } : {}),
      updatedById: ctx.userId,
      ...(repend ? { status: 'PENDING', approvedById: null, approvedAt: null, rejectReason: null } : {}),
    },
    include: ENTRY_INCLUDE,
  });
  await audit(ctx, 'LEDGER_ENTRY_UPDATE', id, { before: snapshot(before), after: snapshot(e) });
  return entryOut(e, s.lockBeforeDate, admin);
}

export async function deleteEntry(ctx: LedgerCtx, id: string) {
  const s = await getSettings(ctx.institutionId);
  const e = await findEntry(ctx, id);
  await assertNotLinked(ctx, id);
  assertUnlocked(ctx, dbDay(e.date)!, s.lockBeforeDate);
  await prisma.ledgerEntry.update({ where: { id }, data: { deletedAt: new Date(), deletedById: ctx.userId } });
  await audit(ctx, 'LEDGER_ENTRY_DELETE', id, { before: snapshot(e) });
  return { id };
}

export async function restoreEntry(ctx: LedgerCtx, id: string) {
  const s = await getSettings(ctx.institutionId);
  const e = await findEntry(ctx, id, true);
  assertUnlocked(ctx, dbDay(e.date)!, s.lockBeforeDate);
  const out = await prisma.ledgerEntry.update({ where: { id }, data: { deletedAt: null, deletedById: null, updatedById: ctx.userId }, include: ENTRY_INCLUDE });
  await audit(ctx, 'LEDGER_ENTRY_RESTORE', id, { after: snapshot(out) });
  return entryOut(out, s.lockBeforeDate, isAdminRole(ctx.role));
}

export async function approveEntry(ctx: LedgerCtx, id: string) {
  const e = await findEntry(ctx, id);
  // money-fixes 13: only PENDING → APPROVED, conditionally (a rejected entry
  // stays rejected; a second approve or a concurrent reject gets 409).
  const r = await prisma.ledgerEntry.updateMany({
    where: { id, institutionId: ctx.institutionId, status: 'PENDING', deletedAt: null },
    data: { status: 'APPROVED', approvedById: ctx.userId, approvedAt: new Date(), rejectReason: null },
  });
  if (r.count !== 1) throw new ConflictError(`Only a pending entry can be approved; this one is ${e.status.toLowerCase()}`);
  await audit(ctx, 'LEDGER_ENTRY_APPROVE', id, { before: { status: e.status } });
  return { id, status: 'APPROVED' };
}

export async function rejectEntry(ctx: LedgerCtx, id: string, reason: string) {
  const e = await findEntry(ctx, id);
  // A rejected "Tutor pay" entry would leave a PAID payout with no expense.
  await assertNotLinked(ctx, id);
  // Conditional, like approve: a concurrent approve can't be overwritten.
  const r = await prisma.ledgerEntry.updateMany({
    where: { id, institutionId: ctx.institutionId, status: 'PENDING', deletedAt: null },
    data: { status: 'REJECTED', rejectReason: reason, approvedById: ctx.userId, approvedAt: new Date() },
  });
  if (r.count !== 1) throw new ConflictError(`Only a pending entry can be rejected; this one is ${e.status.toLowerCase()}`);
  await audit(ctx, 'LEDGER_ENTRY_REJECT', id, { reason });
  return { id, status: 'REJECTED' };
}

// ── Reports ───────────────────────────────────────────────────────────────

const accountName = (accounts: AccountLite[]) => {
  const m = new Map(accounts.map((a) => [a.id, a]));
  return (id: string) => m.get(id) ?? null;
};

function rowOut(r: LedgerRow, acc: (id: string) => AccountLite | null) {
  const a = acc(r.accountId);
  return {
    id: r.id,
    date: r.date,
    source: r.source,
    type: r.type,
    direction: r.direction,
    amount: fromPaisa(r.amount),
    in: r.direction === 'IN' ? fromPaisa(r.amount) : 0,
    out: r.direction === 'OUT' ? fromPaisa(r.amount) : 0,
    accountId: r.accountId,
    account: a ? { id: a.id, name: a.name, nameBn: a.nameBn ?? null } : null,
    categoryKey: r.categoryKey,
    category: SYSTEM_CATEGORIES[r.categoryKey] ? { en: SYSTEM_CATEGORIES[r.categoryKey].en, bn: SYSTEM_CATEGORIES[r.categoryKey].bn } : { en: r.categoryName ?? 'Uncategorised', bn: r.categoryNameBn || r.categoryName || 'শ্রেণিবিহীন' },
    party: r.party,
    reference: r.reference,
    description: r.description,
    branchId: r.branchId,
    entryId: r.entryId ?? null,
  };
}

/** Day book: every money row in the range, oldest first, paginated. */
export async function dayBook(ctx: LedgerCtx, q: RowFilter & { page?: number; pageSize?: number }) {
  const c = await context(ctx.institutionId);
  const range = defaultRange(c.today, q);
  const { rows } = await ledgerRows(ctx.institutionId, range, c);
  const filtered = filterRows(rows, { ...q, ...range });
  const page = q.page ?? 1;
  const pageSize = q.pageSize ?? 50;
  const acc = accountName(c.lites);
  const totalIn = filtered.filter((r) => r.direction === 'IN').reduce((s, r) => s + r.amount, 0);
  const totalOut = filtered.filter((r) => r.direction === 'OUT').reduce((s, r) => s + r.amount, 0);
  return {
    ...range,
    items: filtered.slice((page - 1) * pageSize, page * pageSize).map((r) => rowOut(r, acc)),
    allItems: filtered,
    total: filtered.length,
    totalIn: fromPaisa(totalIn),
    totalOut: fromPaisa(totalOut),
    net: fromPaisa(totalIn - totalOut),
  };
}

function pickAccounts(lites: AccountLite[], accountId?: string) {
  if (!accountId) return lites;
  const a = lites.find((x) => x.id === accountId);
  if (!a) throw new BadRequestError('Unknown account');
  return [a];
}

export async function cashBookReport(ctx: LedgerCtx, q: { from?: string; to?: string; accountId?: string }) {
  const c = await context(ctx.institutionId);
  const range = defaultRange(c.today, q);
  const { rows } = await ledgerRows(ctx.institutionId, { to: range.to }, c);
  const accounts = pickAccounts(c.lites, q.accountId);
  const cb = cashBook(rows, accounts, range.from, range.to);
  const acc = accountName(c.lites);
  return {
    ...range,
    accountId: q.accountId ?? null,
    opening: fromPaisa(cb.opening),
    closing: fromPaisa(cb.closing),
    totalIn: fromPaisa(cb.totalIn),
    totalOut: fromPaisa(cb.totalOut),
    days: cb.days.map((d) => ({
      date: d.date,
      opening: fromPaisa(d.opening),
      receipts: fromPaisa(d.receipts),
      payments: fromPaisa(d.payments),
      closing: fromPaisa(d.closing),
      lines: d.lines.map((l) => ({ ...l, in: fromPaisa(l.in), out: fromPaisa(l.out), balance: fromPaisa(l.balance), account: acc(l.accountId)?.name ?? null })),
    })),
  };
}

export async function accountStatementReport(ctx: LedgerCtx, q: { from?: string; to?: string; accountId?: string }) {
  if (!q.accountId) throw new BadRequestError('Choose an account');
  const c = await context(ctx.institutionId);
  const range = defaultRange(c.today, q);
  const { rows } = await ledgerRows(ctx.institutionId, { to: range.to }, c);
  const accounts = pickAccounts(c.lites, q.accountId);
  const st = statement(rows, accounts, range.from, range.to);
  return {
    ...range,
    account: accounts[0],
    opening: fromPaisa(st.opening),
    closing: fromPaisa(st.closing),
    totalIn: fromPaisa(st.totalIn),
    totalOut: fromPaisa(st.totalOut),
    lines: st.lines.map((l) => ({ ...l, in: fromPaisa(l.in), out: fromPaisa(l.out), balance: fromPaisa(l.balance) })),
  };
}

export async function incomeExpenseReport(ctx: LedgerCtx, q: { from?: string; to?: string; accountId?: string; branchId?: string }) {
  const c = await context(ctx.institutionId);
  const to = q.to ?? c.today;
  const from = q.from ?? `${addDays(`${to.slice(0, 7)}-01`, -150).slice(0, 7)}-01`; // ~6 months
  const range = defaultRange(c.today, { from, to });
  const { rows } = await ledgerRows(ctx.institutionId, range, c);
  const r = incomeVsExpense(filterRows(rows, { accountId: q.accountId, branchId: q.branchId }), range.from, range.to);
  const cat = (x: (typeof r.income)[number]) => ({ ...x, months: Object.fromEntries(Object.entries(x.months).map(([k, v]) => [k, fromPaisa(v)])), total: fromPaisa(x.total) });
  return {
    ...range,
    months: r.months,
    income: r.income.map(cat),
    expense: r.expense.map(cat),
    monthTotals: r.monthTotals.map((m) => ({ month: m.month, income: fromPaisa(m.income), expense: fromPaisa(m.expense), net: fromPaisa(m.net) })),
    totalIncome: fromPaisa(r.totalIncome),
    totalExpense: fromPaisa(r.totalExpense),
    net: fromPaisa(r.net),
  };
}

/** Overview / dashboard widget: this month income vs expense, balances, pending. */
export async function summary(ctx: LedgerCtx) {
  const c = await context(ctx.institutionId);
  const monthStart = `${c.today.slice(0, 7)}-01`;
  const lastMonthStart = `${addDays(monthStart, -1).slice(0, 7)}-01`;
  const { rows } = await ledgerRows(ctx.institutionId, { to: c.today }, c);
  const bal = balancesAt(rows, c.lites, { asOf: c.today });
  const totals = (from: string, to: string) => {
    let income = 0;
    let expense = 0;
    for (const r of rows) {
      if (r.date < from || r.date > to || r.type === 'TRANSFER') continue;
      if (r.type === 'INCOME') income += signed(r);
      else expense -= signed(r);
    }
    return { income: fromPaisa(income), expense: fromPaisa(expense), net: fromPaisa(income - expense) };
  };
  const pending = await prisma.ledgerEntry.count({ where: { institutionId: ctx.institutionId, status: 'PENDING', deletedAt: null } });
  const recent = rows.filter((r) => r.date >= addDays(c.today, -30)).slice(-8).reverse();
  const acc = accountName(c.lites);
  return {
    today: c.today,
    month: c.today.slice(0, 7),
    thisMonth: totals(monthStart, c.today),
    lastMonth: totals(lastMonthStart, addDays(monthStart, -1)),
    balances: c.lites.filter((a) => a.isActive !== false || (bal.get(a.id) ?? 0) !== 0).map((a) => ({ id: a.id, name: a.name, nameBn: a.nameBn ?? null, balance: fromPaisa(bal.get(a.id) ?? 0) })),
    totalBalance: fromPaisa([...bal.values()].reduce((s, x) => s + x, 0)),
    pendingApprovals: pending,
    lockBeforeDate: c.settings.lockBeforeDate,
    recent: recent.map((r) => rowOut(r, acc)),
  };
}

export async function filterOptions(ctx: LedgerCtx) {
  const [accounts, cats, branches] = await Promise.all([
    loadAccounts(ctx.institutionId),
    prisma.ledgerCategory.findMany({ where: { institutionId: ctx.institutionId }, orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }] }),
    prisma.branch.findMany({ where: { institutionId: ctx.institutionId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  return {
    accounts: accounts.map((a) => ({ id: a.id, name: a.name, nameBn: a.nameBn, type: a.type, isActive: a.isActive })),
    categories: [
      ...Object.entries(SYSTEM_CATEGORIES).filter(([k]) => k !== 'sys:uncategorised').map(([key, v]) => ({ key, type: v.type, name: v.en, nameBn: v.bn, system: true })),
      ...cats.map((c) => ({ key: c.id, type: c.type, name: c.name, nameBn: c.nameBn, system: false })),
    ],
    branches,
  };
}
