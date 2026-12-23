import type { Router } from 'express';
import { readFileSync } from 'fs';
import { join } from 'path';
import studentRouter from '../src/modules/students/student.routes';
import guardianRouter from '../src/modules/guardians/guardian.routes';
import userRouter from '../src/modules/users/user.routes';
import staffManagementRouter from '../src/modules/staff/staff.routes';
import hrRouter from '../src/modules/hr/hr.routes';
import attendanceRouter from '../src/modules/attendance/attendance.routes';
import subjectAttendanceRouter from '../src/modules/subject-attendance/subject-attendance.routes';
import examsRouter from '../src/modules/exams/exams.routes';
import resultsRouter from '../src/modules/results/results.routes';
import feeRouter from '../src/modules/fees/fee.routes';
import feeSetupRouter from '../src/modules/fee-setup/fee-setup.routes';
import { enquiriesRouter } from '../src/modules/enquiries/enquiries.routes';
import { crmRouter } from '../src/modules/crm/crm.routes';
import noticesRouter from '../src/modules/notices/notices.routes';
import eventRouter from '../src/modules/events/event.routes';
import { sitesRouter } from '../src/modules/sites/sites.routes';
import { donationsRouter } from '../src/modules/donations/donations.routes';
import { hifzRouter } from '../src/modules/hifz/hifz.routes';
import { coachingRouter } from '../src/modules/coaching/coaching.routes';
import { tutorPayoutsRouter } from '../src/modules/coaching/tutorPayouts.routes';
import { classDiscussionsRouter } from '../src/modules/class-discussions/classDiscussions.routes';
import { familiesRouter } from '../src/modules/families/families.routes';
import { trashRouter } from '../src/modules/trash/trash.routes';
import institutionRouter from '../src/modules/institution/institution.routes';
import branchRouter from '../src/modules/branches/branch.routes';
import reportsRouter from '../src/modules/reports/reports.routes';
import { builderRouter as reportBuilderRouter } from '../src/modules/reports/builder/builder.routes'; // report-builder
import { feeDuesRouter } from '../src/modules/fee-dues/dues.routes';
import { printTemplatesRouter } from '../src/modules/print-templates/printTemplate.routes';
import { smsCreditsRouter } from '../src/modules/sms-credits/smsCredits.routes';
import { tenantPlatformBillingRouter } from '../src/modules/platformBilling/platformBilling.routes';
import { tenantBillingRouter } from '../src/modules/billing/billing.routes';
import { propertiesRouter } from '../src/modules/custom-fields/properties.routes';
import { admitCardsRouter } from '../src/modules/admit-cards/admitCard.routes';
import aiRouter from '../src/modules/ai/ai.routes';
import {
  FEATURES,
  RIGHT_ACTIONS,
  STAFF_ROLES,
  SYSTEM_DEFAULTS,
  allRights,
  diffRights,
  getFeature,
  hasRight,
  isBeyondDefault,
  normalizeRights,
  resolveAction,
  sameRights,
  sanitizeRights,
  systemDefault,
} from '../src/modules/permissions/permissions.catalog';
import { defaultsFromGrants, walkRouter, type RouteGrant } from '../src/modules/permissions/permissions.walker';
import { branchCondition, scopeArgsToBranches } from '../src/config/branchScope';

// =============================================================================
// T6 pure logic: catalogue helpers, method → action mapping, the branch
// filter rewriting, and — most important — that SYSTEM_DEFAULTS is exactly
// what today's routes allow each staff role (walks the real routers).
// =============================================================================

const ROUTERS: [string, Router][] = [
  ['students', studentRouter],
  ['guardians', guardianRouter],
  ['users', userRouter],
  ['staff-management', staffManagementRouter],
  ['hr', hrRouter],
  ['attendance', attendanceRouter],
  ['subject-attendance', subjectAttendanceRouter],
  ['exams', examsRouter],
  ['results', resultsRouter],
  ['fees', feeRouter],
  ['fee-setup', feeSetupRouter],
  ['enquiries', enquiriesRouter],
  ['crm', crmRouter],
  ['notices', noticesRouter],
  ['events', eventRouter],
  ['sites', sitesRouter],
  ['donations', donationsRouter],
  ['hifz', hifzRouter],
  ['coaching', coachingRouter],
  ['tutor-payouts', tutorPayoutsRouter],
  ['class-discussions', classDiscussionsRouter],
  ['families', familiesRouter],
  ['trash', trashRouter],
  ['institution', institutionRouter],
  ['branches', branchRouter],
  ['reports', reportsRouter],
  ['reports/builder', reportBuilderRouter],
  ['fee-dues', feeDuesRouter],
  ['print-templates', printTemplatesRouter],
  ['sms-credits', smsCreditsRouter],
  ['platform-billing', tenantPlatformBillingRouter],
  ['billing', tenantBillingRouter],
  ['properties', propertiesRouter],
  ['admit-cards', admitCardsRouter],
  ['ai', aiRouter],
];

describe('T6 permission catalogue', () => {
  it('normalizes untrusted grids (unknown features/actions dropped, catalogue order)', () => {
    expect(normalizeRights({ students: ['edit', 'view', 'view', 'fly'], nope: ['view'], fees: 'view' })).toEqual({ students: ['view', 'edit'] });
    expect(normalizeRights(null)).toEqual({});
    expect(normalizeRights(['view'])).toEqual({});
    expect(normalizeRights({ reports: ['delete'] })).toEqual({});
  });

  it('ADMIN has every action of every feature', () => {
    const all = allRights();
    for (const f of FEATURES) expect(all[f.key]).toEqual([...f.actions]);
  });

  it('system defaults only use catalogue actions', () => {
    for (const role of STAFF_ROLES) expect(normalizeRights(SYSTEM_DEFAULTS[role])).toEqual(SYSTEM_DEFAULTS[role]);
    expect(systemDefault('ADMIN')).toEqual({});
    expect(systemDefault('STUDENT')).toEqual({});
  });

  it('flags elevation beyond the default, and strips non-elevatable extras', () => {
    expect(isBeyondDefault('TEACHER', 'students', 'view')).toBe(false);
    expect(isBeyondDefault('TEACHER', 'fees', 'create')).toBe(true);
    const s = sanitizeRights('TEACHER', { fees: ['view'], staff: ['view', 'create'], students: ['view'] });
    expect(s.fees).toEqual(['view']);
    expect(s.staff).toBeUndefined(); // teachers have no staff rights by default; staff is not elevatable
    expect(sanitizeRights('ACCOUNTANT', { staff: ['view', 'delete'] }).staff).toEqual(['view']);
  });

  it('diffs and compares grids', () => {
    expect(sameRights({ students: ['edit', 'view'] }, { students: ['view', 'edit'] })).toBe(true);
    expect(diffRights({ students: ['view'] }, { students: ['view', 'edit'], fees: ['view'] })).toEqual([
      { feature: 'students', added: ['edit'], removed: [] },
      { feature: 'fees', added: ['view'], removed: [] },
    ]);
    expect(hasRight({ fees: ['view'] }, 'fees', 'view')).toBe(true);
    expect(hasRight({ fees: ['view'] }, 'fees', 'edit')).toBe(false);
  });

  it('the frontend mirror (frontend/src/lib/permissions.ts) lists the same features, actions and order', () => {
    const src = readFileSync(join(__dirname, '../../frontend/src/lib/permissions.ts'), 'utf8');
    const block = src.slice(src.indexOf('export const FEATURES = ['), src.indexOf('] as const satisfies'));
    const found = [...block.matchAll(/key: '([a-zA-Z]+)',[\s\S]*?actions: \[([^\]]*)\]/g)].map((m) => [m[1], m[2].replace(/[\s']/g, '')]);
    expect(found).toEqual(FEATURES.map((f) => [f.key, f.actions.join(',')]));
  });

  it('maps methods and rules to actions', () => {
    expect(resolveAction('GET', '/x')).toBe('view');
    expect(resolveAction('POST', '/x')).toBe('create');
    expect(resolveAction('PATCH', '/x')).toBe('edit');
    expect(resolveAction('PUT', '/x')).toBe('edit');
    expect(resolveAction('DELETE', '/x')).toBe('delete');
    expect(resolveAction('OPTIONS', '/x')).toBeNull();
    const opts = { skip: [{ path: /^\/me$/ }], rules: [{ method: 'POST', path: /\/approve$/, action: 'approve' as const }], methods: undefined };
    expect(resolveAction('GET', '/me', opts)).toBeNull();
    expect(resolveAction('POST', '/abc/approve', opts)).toBe('approve');
    expect(resolveAction('POST', '/:id/approve', opts)).toBe('approve');
    expect(resolveAction('GET', '/settings', { methods: ['PUT'] })).toBeNull();
    expect(resolveAction('PUT', '/settings', { methods: ['PUT'] })).toBe('edit');
  });
});

describe('T6 defaults are derived from the routes', () => {
  let grants: RouteGrant[];
  beforeAll(() => {
    grants = ROUTERS.flatMap(([, r]) => walkRouter(r));
  });

  it('finds the gated routes of every router', () => {
    for (const [name, r] of ROUTERS) {
      expect({ name, count: walkRouter(r).length }).toEqual({ name, count: expect.any(Number) });
      expect(walkRouter(r).length).toBeGreaterThan(0);
    }
    // the concessions sub-router is reached through the fees router
    expect(grants.some((g) => g.path.startsWith('/concessions'))).toBe(true);
  });

  it('every catalogue checkbox gates at least one route (no dead boxes)', () => {
    const seen = new Set(grants.map((g) => `${g.feature}.${g.action}`));
    const dead = FEATURES.flatMap((f) => f.actions.map((a) => `${f.key}.${a}`)).filter((k) => !seen.has(k));
    expect(dead).toEqual([]);
  });

  it('every resolved action exists in its feature', () => {
    const bad = grants.filter((g) => !(getFeature(g.feature)?.actions as readonly string[]).includes(g.action));
    expect(bad).toEqual([]);
  });

  it('SYSTEM_DEFAULTS equals what the routes allow each staff role today', () => {
    const derived = defaultsFromGrants(grants, RIGHT_ACTIONS);
    // On failure this prints the table to paste into permissions.catalog.ts.
    expect(SYSTEM_DEFAULTS).toEqual(derived);
  });

  it('no route lets a staff role in without its default grid covering it (never weakens)', () => {
    const uncovered = grants.flatMap((g) => g.allowed.filter((r) => !hasRight(SYSTEM_DEFAULTS[r], g.feature, g.action)).map((r) => `${r} ${g.method} ${g.path} → ${g.feature}.${g.action}`));
    expect(uncovered).toEqual([]);
  });
});

describe('T6 branch filter rewriting', () => {
  const B = ['b1', 'b2'];
  it('adds the branch condition to reads and keeps existing AND/where', () => {
    const a = scopeArgsToBranches('Class', 'findMany', { where: { name: 'X', AND: [{ level: 1 }] } }, B);
    expect(a).toEqual({ where: { name: 'X', AND: [{ level: 1 }, { branchId: { in: B } }] } });
    const u = scopeArgsToBranches('Student', 'findUnique', { where: { id: 's1' } }, B) as { where: { id: string; AND: unknown[] } };
    expect(u.where.id).toBe('s1');
    expect(u.where.AND).toHaveLength(1);
    expect(scopeArgsToBranches('Invoice', 'count', undefined, B)).toEqual({ where: { AND: [branchCondition('Invoice', B)] } });
  });
  it('leaves writes and unrelated models alone', () => {
    const args = { data: { name: 'x' } };
    expect(scopeArgsToBranches('Class', 'create', args, B)).toBe(args);
    expect(scopeArgsToBranches('Notice', 'findMany', args, B)).toBe(args);
  });
  it('students belong to their class, else section, else own branch; enquiries keep the unfiled pool', () => {
    expect(JSON.stringify(branchCondition('Student', B))).toContain('"class":{"branchId"');
    expect(branchCondition('AdmissionEnquiry', B)).toEqual({ OR: [{ branchId: { in: B } }, { branchId: null }] });
    expect(branchCondition('Payment', B)).toHaveProperty('invoice.student.OR');
  });
});
