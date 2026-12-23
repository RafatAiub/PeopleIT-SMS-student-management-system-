import { UserRole } from '@prisma/client';

// =============================================================================
// T6 permission catalogue — THE list of features × actions in the role grid,
// and the "System default" grid of every built-in staff role.
//
// Pure (no DB, no Express): unit-tested in tests/permissions-logic.test.ts.
// Mirrored for labels in frontend/src/lib/permissions.ts (keep both in the
// same order).
//
// SYSTEM_DEFAULTS is derived from what the routes allow today: for every
// route behind rights('<feature>') the HTTP method (or a rule) names an
// action, and a staff role gets that action by default when at least one such
// route's requireRole(...) lets the role in. tests/permissions-logic.test.ts
// walks the real routers and fails if a route lets a staff role in that its
// default grid does not cover — so defaults can never take today's access
// away. A ticked box only matters where the route's own role check also
// passes, except for ELEVATION: a right ticked beyond the role's system
// default opens routes that ADMIN may use (see permission.middleware.ts).
// =============================================================================

export const RIGHT_ACTIONS = ['view', 'create', 'edit', 'delete', 'export', 'approve'] as const;
export type RightAction = (typeof RIGHT_ACTIONS)[number];

export interface FeatureDefinition {
  key: string;
  label: string;
  labelBn: string;
  actions: readonly RightAction[];
  /** Per-feature wording for an action (e.g. approve → "Publish"). */
  actionLabels?: Partial<Record<RightAction, { en: string; bn: string }>>;
  /** T0 module key — the row is hidden when the module is off. */
  module?: string;
  /**
   * false ⇒ a grid can only REMOVE this feature's rights from a role, never
   * add rights beyond its system default (account and role management stays
   * with ADMIN, so nobody can grant themselves an ADMIN login).
   */
  elevatable?: boolean;
}

export const FEATURES = [
  {
    key: 'students',
    label: 'Students',
    labelBn: 'শিক্ষার্থী',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: { approve: { en: 'Approve applications', bn: 'আবেদন অনুমোদন' } },
  },
  { key: 'guardians', label: 'Guardians', labelBn: 'অভিভাবক', actions: ['view', 'create', 'edit', 'delete'] },
  {
    key: 'staff',
    label: 'Staff, users & payroll',
    labelBn: 'কর্মী, ব্যবহারকারী ও বেতন',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: { approve: { en: 'Approve sign-ups, pay salaries', bn: 'নিবন্ধন অনুমোদন, বেতন প্রদান' } },
    elevatable: false,
  },
  { key: 'attendance', label: 'Attendance', labelBn: 'উপস্থিতি', actions: ['view', 'create', 'edit'] },
  {
    key: 'exams',
    label: 'Exams & results',
    labelBn: 'পরীক্ষা ও ফলাফল',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: { approve: { en: 'Publish', bn: 'প্রকাশ' } },
  },
  {
    key: 'admitCards',
    label: 'Admit cards & seat plans',
    labelBn: 'প্রবেশপত্র ও আসন বিন্যাস',
    actions: ['view', 'create', 'edit', 'delete', 'export'],
    actionLabels: { export: { en: 'Print admit cards & seat plans', bn: 'প্রবেশপত্র ও আসন বিন্যাস প্রিন্ট' } },
    module: 'admit_cards',
  },
  {
    key: 'fees',
    label: 'Fees, invoices & payments',
    labelBn: 'ফি, ইনভয়েস ও পেমেন্ট',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: { approve: { en: 'Collect payments', bn: 'পেমেন্ট গ্রহণ' } },
  },
  {
    key: 'feeAdjustments',
    label: 'Discounts, refunds & reversals',
    labelBn: 'ছাড়, ফেরত ও রিভার্সাল',
    actions: ['view', 'create', 'approve'],
    actionLabels: {
      create: { en: 'Request discounts, record refunds', bn: 'ছাড়ের অনুরোধ, ফেরত লিপিবদ্ধ' },
      approve: { en: 'Approve discounts, reverse payments, waive fines', bn: 'ছাড় অনুমোদন, পেমেন্ট রিভার্স, জরিমানা মওকুফ' },
    },
  },
  {
    key: 'feeDues',
    label: 'Fee dues, reminders & restrictions',
    labelBn: 'বকেয়া, রিমাইন্ডার ও নিষেধাজ্ঞা',
    actions: ['view', 'create', 'edit', 'export'],
    actionLabels: {
      create: { en: 'Send reminders', bn: 'রিমাইন্ডার পাঠান' },
      edit: { en: 'Block, exempt & settings', bn: 'আটকানো, অব্যাহতি ও সেটিংস' },
      export: { en: 'Fee reports & export', bn: 'ফি রিপোর্ট ও এক্সপোর্ট' },
    },
  },
  {
    key: 'aiFeeRecovery',
    label: 'AI fee recovery',
    labelBn: 'এআই ফি আদায়',
    actions: ['view', 'create', 'edit', 'approve'],
    actionLabels: {
      create: { en: 'Prepare reminders', bn: 'রিমাইন্ডার তৈরি' },
      edit: { en: 'Settings', bn: 'সেটিংস' },
      approve: { en: 'Approve & send SMS', bn: 'অনুমোদন ও এসএমএস পাঠানো' },
    },
  },
  {
    key: 'printDesigns',
    label: 'Print designs',
    labelBn: 'প্রিন্ট ডিজাইন',
    actions: ['view', 'create', 'edit', 'delete', 'export'],
    actionLabels: { export: { en: 'Bulk print & invoice export', bn: 'একসাথে প্রিন্ট ও ইনভয়েস এক্সপোর্ট' } },
  },
  {
    key: 'admissions',
    label: 'Admissions & CRM',
    labelBn: 'ভর্তি ও CRM',
    actions: ['view', 'create', 'edit', 'delete', 'export', 'approve'],
    actionLabels: { approve: { en: 'Convert to student', bn: 'শিক্ষার্থীতে রূপান্তর' } },
  },
  { key: 'notices', label: 'Notices', labelBn: 'নোটিশ', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'events', label: 'Events', labelBn: 'ইভেন্ট', actions: ['view', 'create', 'edit', 'delete'] },
  {
    key: 'website',
    label: 'Website',
    labelBn: 'ওয়েবসাইট',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: { approve: { en: 'Publish', bn: 'প্রকাশ' } },
  },
  {
    key: 'donations',
    label: 'Donations',
    labelBn: 'দান',
    actions: ['view', 'create', 'edit', 'delete', 'export'],
    module: 'islamic.donations',
  },
  {
    key: 'hifz',
    label: 'Hifz (Quran memorisation)',
    labelBn: 'হিফজ',
    actions: ['view', 'create', 'edit', 'delete', 'export'],
    module: 'islamic.hifz',
  },
  {
    key: 'coaching',
    label: 'Coaching batches & tutor pay',
    labelBn: 'কোচিং ব্যাচ ও শিক্ষক সম্মানী',
    actions: ['view', 'create', 'edit', 'delete', 'export'],
    actionLabels: { export: { en: 'Tutor pay report & export', bn: 'শিক্ষক সম্মানী রিপোর্ট ও এক্সপোর্ট' } },
    module: 'coaching',
  },
  {
    // Tutor sessions & payouts (module tutor_payouts). Tutors: own sessions.
    key: 'tutorPayouts',
    label: 'Tutor sessions & payouts',
    labelBn: 'টিউটর সেশন ও পেমেন্ট',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: {
      create: { en: 'Record sessions', bn: 'সেশন যোগ' },
      edit: { en: 'Edit sessions, build & adjust payouts', bn: 'সেশন সম্পাদনা, পেমেন্ট তৈরি ও সমন্বয়' },
      approve: { en: 'Approve sessions & payouts, mark paid', bn: 'সেশন ও পেমেন্ট অনুমোদন, পরিশোধ' },
    },
    module: 'tutor_payouts',
  },
  {
    // class-discussions: a feed per class. Teachers only in classes they teach.
    key: 'classDiscussions',
    label: 'Class discussions',
    labelBn: 'ক্লাস আলোচনা',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: {
      create: { en: 'Post and comment', bn: 'পোস্ট ও মন্তব্য' },
      edit: { en: 'Edit, pin, comments on/off', bn: 'সম্পাদনা, পিন, মন্তব্য চালু/বন্ধ' },
      delete: { en: 'Delete posts and comments', bn: 'পোস্ট ও মন্তব্য মুছুন' },
      approve: { en: 'Hide comments (moderate)', bn: 'মন্তব্য লুকান (মডারেশন)' },
    },
    module: 'class_discussions',
  },
  {
    key: 'families',
    label: 'Families',
    labelBn: 'পরিবার',
    actions: ['view', 'create', 'edit', 'delete', 'approve'],
    actionLabels: { approve: { en: 'Collect payments', bn: 'পেমেন্ট গ্রহণ' } },
  },
  {
    key: 'trash',
    label: 'Trash',
    labelBn: 'ট্র্যাশ',
    actions: ['view', 'edit', 'delete'],
    actionLabels: { edit: { en: 'Restore', bn: 'ফেরত আনুন' }, delete: { en: 'Delete permanently', bn: 'স্থায়ীভাবে মুছুন' } },
  },
  {
    key: 'settings',
    label: 'School settings & branches',
    labelBn: 'স্কুল সেটিংস ও শাখা',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'smsCredits',
    label: 'SMS credits',
    labelBn: 'এসএমএস ক্রেডিট',
    actions: ['view', 'create', 'edit', 'delete', 'export', 'approve'],
    actionLabels: {
      create: { en: 'Request sender ID', bn: 'সেন্ডার আইডির অনুরোধ' },
      edit: { en: 'Settings', bn: 'সেটিংস' },
      delete: { en: 'Cancel sender ID request', bn: 'সেন্ডার আইডির অনুরোধ বাতিল' },
      approve: { en: 'Buy credits', bn: 'ক্রেডিট কিনুন' },
    },
  },
  {
    key: 'billing',
    label: 'Subscription & platform bills',
    labelBn: 'সাবস্ক্রিপশন ও প্ল্যাটফর্ম বিল',
    actions: ['view', 'approve'],
    // P1b: also submits manual bKash/Nagad payments (bills and SMS packs).
    actionLabels: { approve: { en: 'Pay bills (online or bKash/Nagad manual)', bn: 'বিল পরিশোধ (অনলাইন বা বিকাশ/নগদ ম্যানুয়াল)' } },
  },
  { key: 'reports', label: 'Reports & analytics', labelBn: 'রিপোর্ট ও বিশ্লেষণ', actions: ['view', 'export'] },
  {
    // report-builder: custom reports. Each source also needs its own view right (students.view, fees.view …).
    key: 'reportBuilder',
    label: 'Report builder',
    labelBn: 'রিপোর্ট বিল্ডার',
    actions: ['view', 'create', 'export', 'approve'],
    actionLabels: {
      view: { en: 'Run & preview reports', bn: 'রিপোর্ট চালানো ও প্রিভিউ' },
      create: { en: 'Save own reports', bn: 'নিজের রিপোর্ট সংরক্ষণ' },
      export: { en: 'Export CSV & Excel', bn: 'CSV ও Excel এক্সপোর্ট' },
      approve: { en: 'Share with school & schedule emails', bn: 'স্কুলে শেয়ার ও নির্ধারিত ইমেইল' },
    },
    module: 'report_builder',
  },
  // T17: Settings → Properties (custom properties of every object). ADMIN only by default.
  { key: 'properties', label: 'Properties (custom fields)', labelBn: 'প্রপার্টি (কাস্টম ফিল্ড)', actions: ['view', 'create', 'edit', 'delete'] },
] as const satisfies readonly FeatureDefinition[];

export type FeatureKey = (typeof FEATURES)[number]['key'];
export const FEATURE_KEYS: FeatureKey[] = FEATURES.map((f) => f.key);

/** `{ students: ['view','create'], … }` — the stored and served shape. */
export type Rights = Partial<Record<FeatureKey, RightAction[]>>;

/** Built-in roles whose grid an ADMIN may edit and base custom roles on. */
export const STAFF_ROLES = [
  UserRole.TEACHER,
  UserRole.ACCOUNTANT,
  UserRole.LIBRARIAN,
  UserRole.TRANSPORT_OFFICER,
  UserRole.MANAGEMENT,
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export function isStaffRole(role: string | undefined | null): role is StaffRole {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

/** Roles that always have every right (never governed, never locked out). */
export function isAllPowerful(role: string | undefined | null): boolean {
  return role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
}

const featureMap = new Map<string, FeatureDefinition>(FEATURES.map((f) => [f.key, f as FeatureDefinition]));
export function getFeature(key: string): FeatureDefinition | undefined {
  return featureMap.get(key);
}

/** Every right of every feature (ADMIN). */
export function allRights(): Rights {
  const out: Rights = {};
  for (const f of FEATURES) out[f.key] = [...f.actions];
  return out;
}

/**
 * System default grid per built-in staff role — today's access, derived from
 * the routes (see the header). Regenerate with the walker in
 * tests/permissions-logic.test.ts when a route's roles change.
 */
export const SYSTEM_DEFAULTS: Record<StaffRole, Rights> = {
  TEACHER: {
    // B061: no students delete/approve. B003: notices edit/delete only for
    // the teacher's own notices (author rule in notices.routes.ts).
    students: ['view', 'create', 'edit'],
    guardians: ['view'],
    attendance: ['view', 'create'],
    exams: ['view', 'create', 'edit', 'delete'],
    admitCards: ['view', 'export'],
    notices: ['view', 'create'],
    events: ['view'],
    website: ['view', 'create', 'edit'],
    families: ['view'],
    hifz: ['view', 'create', 'edit', 'delete', 'export'],
    coaching: ['view'],
    tutorPayouts: ['view', 'create', 'edit', 'delete'],
    classDiscussions: ['view', 'create', 'edit', 'delete', 'approve'],
    trash: ['edit'],
    reports: ['view', 'export'],
  },
  ACCOUNTANT: {
    students: ['view'],
    guardians: ['view'],
    staff: ['view'],
    attendance: ['view'],
    fees: ['view', 'create', 'edit', 'delete', 'approve'],
    feeAdjustments: ['view', 'create'],
    feeDues: ['view', 'create', 'edit', 'export'],
    aiFeeRecovery: ['view', 'create', 'edit', 'approve'],
    printDesigns: ['view', 'export'],
    notices: ['view'],
    events: ['view'],
    donations: ['view', 'create', 'edit', 'delete', 'export'],
    coaching: ['view', 'create', 'edit', 'export'],
    tutorPayouts: ['view', 'create', 'edit', 'delete', 'approve'],
    families: ['view', 'create', 'edit', 'approve'],
    trash: ['edit'],
    reports: ['view', 'export'],

    reportBuilder: ['view', 'create', 'export', 'approve'],
  },
  LIBRARIAN: {
    students: ['view'],
    notices: ['view'],
    events: ['view'],
    trash: ['edit'],
  },
  TRANSPORT_OFFICER: {
    notices: ['view'],
    events: ['view'],
    trash: ['edit'],
  },
  MANAGEMENT: {
    feeDues: ['view', 'export'],
    notices: ['view'],
    events: ['view'],
    families: ['view', 'create', 'edit'],
    hifz: ['view', 'create', 'edit', 'export'],
    coaching: ['view', 'create', 'edit', 'export'],
    tutorPayouts: ['view', 'create', 'edit', 'delete', 'approve'],
    trash: ['edit'],
    reports: ['view', 'export'],
  },
};

/**
 * Earlier system defaults that were later tightened (B061, B003). A school
 * grid saved while one of these was the default — i.e. identical to it — was
 * never really customised, so it resolves to today's default instead of
 * keeping the old, wider rights (which would now count as elevation).
 */
export const LEGACY_DEFAULTS: Partial<Record<StaffRole, Rights[]>> = {
  TEACHER: [
    {
      students: ['view', 'create', 'edit', 'delete', 'approve'],
      guardians: ['view'],
      attendance: ['view', 'create'],
      exams: ['view', 'create', 'edit', 'delete'],
      notices: ['view', 'create', 'edit', 'delete'],
      events: ['view'],
      website: ['view', 'create', 'edit'],
      families: ['view'],
      hifz: ['view', 'create', 'edit', 'delete', 'export'],
      trash: ['edit'],
      reports: ['view', 'export'],
    },
  ],
};

/** True when a stored grid is exactly an earlier system default of the role. */
export function isLegacyDefault(role: string, rights: Rights): boolean {
  if (!isStaffRole(role)) return false;
  return (LEGACY_DEFAULTS[role] ?? []).some((old) => sameRights(old, rights));
}

/**
 * Cleans an untrusted grid: known features and actions only, each action
 * listed by its feature, de-duplicated, in catalogue order.
 */
export function normalizeRights(input: unknown): Rights {
  const out: Rights = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  const src = input as Record<string, unknown>;
  for (const f of FEATURES) {
    const v = src[f.key];
    if (!Array.isArray(v)) continue;
    const wanted = new Set(v.filter((a): a is string => typeof a === 'string'));
    const actions = (f.actions as readonly RightAction[]).filter((a) => wanted.has(a));
    if (actions.length) out[f.key] = actions;
  }
  return out;
}

export function hasRight(rights: Rights | undefined, feature: string, action: string): boolean {
  const list = rights?.[feature as FeatureKey];
  return !!list && (list as string[]).includes(action);
}

export function systemDefault(role: string): Rights {
  return isStaffRole(role) ? normalizeRights(SYSTEM_DEFAULTS[role]) : {};
}

/** True when the right is NOT part of the role's system default (elevation). */
export function isBeyondDefault(role: string, feature: string, action: string): boolean {
  return !hasRight(systemDefault(role), feature, action);
}

export function isElevatable(feature: string): boolean {
  return getFeature(feature)?.elevatable !== false;
}

/**
 * The grid as it may be saved for a role: normalised, and without rights
 * beyond the role's default on non-elevatable features.
 */
export function sanitizeRights(role: string, input: unknown): Rights {
  const rights = normalizeRights(input);
  const def = systemDefault(role);
  for (const f of FEATURES) {
    if (isElevatable(f.key) || !rights[f.key]) continue;
    const kept = (rights[f.key] as RightAction[]).filter((a) => hasRight(def, f.key, a));
    if (kept.length) rights[f.key] = kept;
    else delete rights[f.key];
  }
  return rights;
}

/** Same grid? (order-insensitive) */
export function sameRights(a: Rights, b: Rights): boolean {
  const na = normalizeRights(a);
  const nb = normalizeRights(b);
  return FEATURE_KEYS.every((k) => (na[k] ?? []).join(',') === (nb[k] ?? []).join(','));
}

/** Per-feature change list for the audit log: what was added and removed. */
export function diffRights(before: Rights, after: Rights): { feature: string; added: string[]; removed: string[] }[] {
  const out: { feature: string; added: string[]; removed: string[] }[] = [];
  for (const k of FEATURE_KEYS) {
    const b = new Set(before[k] ?? []);
    const a = new Set(after[k] ?? []);
    const added = [...a].filter((x) => !b.has(x));
    const removed = [...b].filter((x) => !a.has(x));
    if (added.length || removed.length) out.push({ feature: k, added, removed });
  }
  return out;
}

// ── Route → action mapping (used by rights() and by the route walker) ───────

export interface RouteRule {
  /** HTTP method (upper case); omitted ⇒ any method. */
  method?: string;
  /** Matched against the path relative to the router (e.g. "/:id/publish" or "/abc/publish"). */
  path: RegExp;
  action: RightAction;
}

export interface RightsOptions {
  /** Self-service paths never gated by the grid (e.g. /me). Matched like rules. */
  skip?: { method?: string; path: RegExp }[];
  /** Only gate these methods (others pass through untouched). */
  methods?: string[];
  /** First matching rule wins; otherwise GET→view, POST→create, PUT/PATCH→edit, DELETE→delete. */
  rules?: RouteRule[];
}

const METHOD_ACTION: Record<string, RightAction> = { GET: 'view', HEAD: 'view', POST: 'create', PUT: 'edit', PATCH: 'edit', DELETE: 'delete' };

/** The action a request needs, or null when the grid does not gate it. */
export function resolveAction(method: string, path: string, opts: RightsOptions = {}): RightAction | null {
  const m = method.toUpperCase();
  if (m === 'OPTIONS') return null;
  if (opts.methods && !opts.methods.includes(m)) return null;
  const matches = (r: { method?: string; path: RegExp }) => (!r.method || r.method === m) && r.path.test(path);
  if (opts.skip?.some(matches)) return null;
  const rule = opts.rules?.find(matches);
  if (rule) return rule.action;
  return METHOD_ACTION[m] ?? null;
}
