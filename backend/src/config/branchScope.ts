import { Prisma } from '@prisma/client';
import { currentBranchScope } from './requestContext';
import { ForbiddenError } from '../utils/AppError';

// =============================================================================
// T6 branch scoping — one Prisma query middleware, like softDelete.ts.
//
// While serving a request from a branch-limited staff user (UserBranch rows;
// set into the request context by setTenant), every top-level READ (and
// updateMany) of the branch-owned models below gets an extra AND condition
// so rows of other branches simply do not exist for that user: lists,
// counts, look-ups by id ("not found"), dashboards and reports built with
// Prisma. Writes are checked where a branch is chosen: creating/moving a
// student, creating a class, filing an enquiry under a branch.
//
// A student's branch is its class's branch (the class is required to have
// one), else its section's class's branch, else Student.branchId when it has
// neither class nor section.
//
// Unscoped users (no UserBranch rows), ADMIN, SUPER_ADMIN, students,
// guardians, background jobs and scripts are never filtered.
//
// Not covered: raw SQL ($queryRaw) and nested include/select lists of a
// row that is itself in scope (e.g. guardian.students) — see the T6 doc.
// =============================================================================

type Obj = Record<string, unknown>;

const READ_ACTIONS = new Set(['findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy', 'updateMany']);

export function studentScope(branchIds: string[]): Obj {
  const inB = { in: branchIds };
  return {
    OR: [
      { class: { branchId: inB } },
      { classId: null, section: { class: { branchId: inB } } },
      { classId: null, sectionId: null, branchId: inB },
    ],
  };
}

/** The extra condition per model, or null when the model is not branch-owned. */
export function branchCondition(model: string, branchIds: string[]): Obj | null {
  const inB = { in: branchIds };
  switch (model) {
    case 'Student':
      return studentScope(branchIds);
    case 'Class':
    case 'TimetableSlot':
      return { branchId: inB };
    case 'Section':
      return { class: { branchId: inB } };
    // Per-student rows, incl. P2/P4 fee rows (raw-SQL dues queries use studentBranchSql).
    case 'Attendance':
    case 'SubjectAttendance':
    case 'ExamResult':
    case 'Invoice':
    case 'StudentFeeProfile':
    case 'StudentFeeStatus':
    case 'FeeDuesReminderLog':
      return { student: studentScope(branchIds) };
    case 'InvoiceFine':
    case 'Payment':
      return { invoice: { student: studentScope(branchIds) } };
    case 'AdmissionEnquiry':
      // Unfiled enquiries (no branch, e.g. from the public form) stay visible
      // to every branch as the shared pool.
      return { OR: [{ branchId: inB }, { branchId: null }] };
    default:
      return null;
  }
}

export const BRANCH_SCOPED_MODELS = [
  'Student', 'Class', 'TimetableSlot', 'Section', 'Attendance', 'SubjectAttendance', 'ExamResult', 'Invoice', 'Payment', 'AdmissionEnquiry',
  'StudentFeeProfile', 'StudentFeeStatus', 'FeeDuesReminderLog', 'InvoiceFine',
];

/** Rewrites one query's args for the given branch limit. Exported for tests. */
export function scopeArgsToBranches(model: string, action: string, args: Obj | undefined, branchIds: string[]): Obj | undefined {
  if (!READ_ACTIONS.has(action)) return args;
  const cond = branchCondition(model, branchIds);
  if (!cond) return args;
  const a: Obj = { ...(args ?? {}) };
  const where: Obj = a.where && typeof a.where === 'object' ? { ...(a.where as Obj) } : {};
  const and = where.AND === undefined ? [] : Array.isArray(where.AND) ? (where.AND as unknown[]) : [where.AND];
  where.AND = [...and, cond];
  a.where = where;
  return a;
}

/**
 * Raw-SQL twin of studentScope() for queries that bypass Prisma (P4 dues and
 * fee reports). `alias` is the Student table alias in the query. Returns
 * `TRUE` when the current request is not branch-limited.
 */
export function studentBranchSql(alias = 'st', branchIds: string[] | null = currentBranchScope()): Prisma.Sql {
  if (!branchIds || !branchIds.length) return Prisma.sql`TRUE`;
  const a = Prisma.raw(`"${alias.replace(/"/g, '')}"`);
  const ids = Prisma.join(branchIds);
  return Prisma.sql`(
    EXISTS (SELECT 1 FROM "Class" t6c WHERE t6c.id = ${a}."classId" AND t6c."branchId" IN (${ids}))
    OR (${a}."classId" IS NULL AND EXISTS (
      SELECT 1 FROM "Section" t6s JOIN "Class" t6sc ON t6sc.id = t6s."classId"
      WHERE t6s.id = ${a}."sectionId" AND t6sc."branchId" IN (${ids})))
    OR (${a}."classId" IS NULL AND ${a}."sectionId" IS NULL AND ${a}."branchId" IN (${ids}))
  )`;
}

/** Lookup used for write checks; injected by config/prisma.ts (no import cycle). */
export type BranchLookup = {
  classBranch(classId: string): Promise<string | null>;
  sectionBranch(sectionId: string): Promise<string | null>;
};

const str = (v: unknown): string | undefined => {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && typeof (v as Obj).set === 'string') return (v as Obj).set as string;
  return undefined;
};
const connectId = (v: unknown): string | undefined => {
  const c = v && typeof v === 'object' ? ((v as Obj).connect as Obj | undefined) : undefined;
  return c && typeof c.id === 'string' ? c.id : undefined;
};

async function assertWriteInScope(model: string, data: Obj, branchIds: string[], lookup: BranchLookup): Promise<Obj> {
  const deny = () => {
    throw new ForbiddenError('That branch is outside the branches you are allowed to work with.');
  };
  const inScope = (b: string | null | undefined) => !!b && branchIds.includes(b);
  if (model === 'Student') {
    const classId = str(data.classId) ?? connectId(data.class);
    const sectionId = str(data.sectionId) ?? connectId(data.section);
    const branchId = str(data.branchId) ?? connectId(data.branch);
    if (classId && !inScope(await lookup.classBranch(classId))) deny();
    if (sectionId && !inScope(await lookup.sectionBranch(sectionId))) deny();
    if (branchId && !inScope(branchId)) deny();
  } else if (model === 'Class') {
    const branchId = str(data.branchId) ?? connectId(data.branch);
    if (branchId && !inScope(branchId)) deny();
  } else if (model === 'Section') {
    const classId = str(data.classId) ?? connectId(data.class);
    if (classId && !inScope(await lookup.classBranch(classId))) deny();
  } else if (model === 'AdmissionEnquiry') {
    const branchId = str(data.branchId) ?? connectId(data.branch);
    if (branchId && !inScope(branchId)) deny();
  }
  return data;
}

const WRITE_CHECKED = new Set(['Student', 'Class', 'Section', 'AdmissionEnquiry']);

export function makeBranchScopeMiddleware(lookup: BranchLookup): Prisma.Middleware {
  return async (params, next) => {
    const branchIds = params.model ? currentBranchScope() : null;
    if (!branchIds || !params.model) return next(params);
    if (READ_ACTIONS.has(params.action)) {
      const data = (params.args as Obj | undefined)?.data;
      if (params.action === 'updateMany' && WRITE_CHECKED.has(params.model) && data && typeof data === 'object') {
        await assertWriteInScope(params.model, data as Obj, branchIds, lookup);
      }
      params.args = scopeArgsToBranches(params.model, params.action, params.args, branchIds);
    } else if (WRITE_CHECKED.has(params.model) && (params.action === 'create' || params.action === 'update' || params.action === 'upsert')) {
      const args = (params.args ?? {}) as Obj;
      if (params.action === 'upsert') {
        if (args.create) await assertWriteInScope(params.model, args.create as Obj, branchIds, lookup);
        if (args.update) await assertWriteInScope(params.model, args.update as Obj, branchIds, lookup);
      } else if (args.data && typeof args.data === 'object') {
        const data = args.data as Obj;
        // A new enquiry from a single-branch user is filed under that branch.
        if (params.model === 'AdmissionEnquiry' && params.action === 'create' && branchIds.length === 1 && typeof data.institutionId === 'string' && data.branchId === undefined) {
          data.branchId = branchIds[0];
        }
        await assertWriteInScope(params.model, data, branchIds, lookup);
      }
    } else if (WRITE_CHECKED.has(params.model) && params.action === 'createMany') {
      const rows = ((params.args as Obj)?.data ?? []) as Obj[];
      for (const r of Array.isArray(rows) ? rows : [rows]) await assertWriteInScope(params.model, r, branchIds, lookup);
    }
    return next(params);
  };
}
