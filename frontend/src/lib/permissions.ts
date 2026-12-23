/**
 * T6 permission catalogue (frontend mirror of
 * backend/src/modules/permissions/permissions.catalog.ts — keep the feature
 * list in the same order) plus the pure helpers behind useCan(), the sidebar
 * and the route guard.
 *
 * Pure (no React, no network): tested by lib/__tests__/permissions-logic.test.ts.
 * The backend is the real gate (403 PERMISSION_DENIED); this only hides what
 * the user can't use.
 */

export const RIGHT_ACTIONS = ['view', 'create', 'edit', 'delete', 'export', 'approve'] as const;
export type RightAction = (typeof RIGHT_ACTIONS)[number];

export const ACTION_LABELS: Record<RightAction, { en: string; bn: string }> = {
  view: { en: 'View', bn: 'দেখা' },
  create: { en: 'Create', bn: 'তৈরি' },
  edit: { en: 'Edit', bn: 'সম্পাদনা' },
  delete: { en: 'Delete', bn: 'মুছে ফেলা' },
  export: { en: 'Export', bn: 'এক্সপোর্ট' },
  approve: { en: 'Approve', bn: 'অনুমোদন' },
};

export interface FeatureDefinition {
  key: string;
  label: string;
  labelBn: string;
  actions: readonly RightAction[];
  actionLabels?: Partial<Record<RightAction, { en: string; bn: string }>>;
  module?: string;
  /** false ⇒ can only be removed from a role, never added beyond its default. */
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
    label: 'Hifz tracker',
    labelBn: 'হিফজ ট্র্যাকার',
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
    // report-builder: custom reports. Each source also needs its own view right.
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
  // T17: Settings → Properties. ADMIN only by default.
  { key: 'properties', label: 'Properties (custom fields)', labelBn: 'প্রপার্টি (কাস্টম ফিল্ড)', actions: ['view', 'create', 'edit', 'delete'] },
] as const satisfies readonly FeatureDefinition[];

export type FeatureKey = (typeof FEATURES)[number]['key'];
export type Rights = Partial<Record<string, RightAction[]>>;

export const STAFF_ROLES = ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABELS: Record<string, { en: string; bn: string }> = {
  ADMIN: { en: 'Administrator', bn: 'প্রশাসক' },
  TEACHER: { en: 'Teacher', bn: 'শিক্ষক' },
  ACCOUNTANT: { en: 'Accountant', bn: 'হিসাবরক্ষক' },
  LIBRARIAN: { en: 'Librarian', bn: 'গ্রন্থাগারিক' },
  TRANSPORT_OFFICER: { en: 'Transport officer', bn: 'পরিবহন কর্মকর্তা' },
  MANAGEMENT: { en: 'Management', bn: 'ব্যবস্থাপনা' },
};

export function isStaffRole(role: string | undefined | null): role is StaffRole {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

/** GET /me/permissions */
export interface MyPermissions {
  role: string;
  governed: boolean;
  source: 'all' | 'custom' | 'school' | 'default' | 'none';
  customRole: { id: string; name: string; nameBn: string | null } | null;
  rights: Rights;
  elevated: Rights;
  branchIds: string[] | null;
  branches: { id: string; name: string; nameBn: string | null; isActive: boolean }[] | null;
}

export function getFeature(key: string): FeatureDefinition | undefined {
  return (FEATURES as readonly FeatureDefinition[]).find((f) => f.key === key);
}

export function hasRight(rights: Rights | undefined, feature: string, action: string): boolean {
  return !!rights?.[feature]?.includes(action as RightAction);
}

/**
 * Can the user do it? Ungoverned users (ADMIN, SUPER_ADMIN, students,
 * guardians) and an unknown state (still loading) answer true — the role
 * checks and the server decide for them.
 */
export function can(perms: MyPermissions | undefined | null, feature: string, action: RightAction = 'view'): boolean {
  if (!perms || !perms.governed) return true;
  return hasRight(perms.rights, feature, action);
}

export function actionLabel(feature: FeatureDefinition, action: RightAction, lang: 'en' | 'bn'): string {
  const l = feature.actionLabels?.[action] ?? ACTION_LABELS[action];
  return lang === 'bn' ? l.bn : l.en;
}

// ── Pages ↔ rights (sidebar + route guard) ──────────────────────────────────

type Perm = readonly [string, RightAction];

/** Longest-prefix match on the page path. null ⇒ self-service, not gated. */
const ROUTE_PERMS: [string, Perm | null][] = [
  ['/students/admission', ['students', 'create']],
  ['/students/bulk-data', ['students', 'create']],
  ['/students/online-registrations', ['students', 'approve']],
  ['/students/assign-roll-no', ['students', 'edit']],
  ['/students/reset-password', ['students', 'edit']],
  ['/students/generate-result', ['exams', 'view']],
  ['/students/categories', null],
  ['/students', ['students', 'view']],
  ['/parents', ['guardians', 'view']],
  ['/admissions/tasks', null],
  ['/admissions', ['admissions', 'view']],
  ['/family/mine', null],
  ['/families', ['families', 'view']],
  ['/fees/collect', ['fees', 'approve']],
  ['/fees/dues/settings', ['feeDues', 'edit']],
  ['/fees/dues', ['feeDues', 'view']],
  ['/ai/fee-recovery', ['aiFeeRecovery', 'view']],
  ['/fees/reports', ['feeDues', 'export']],
  ['/fees/demo-checkout', null],
  ['/fees', ['fees', 'view']],
  ['/sms', ['smsCredits', 'view']],
  ['/billing', ['billing', 'view']],
  ['/subject-attendance', ['attendance', 'view']],
  ['/attendance', ['attendance', 'view']],
  ['/exams/admit-cards', ['admitCards', 'view']],
  ['/exams/seat-plan', ['admitCards', 'view']],
  ['/exams', ['exams', 'view']],
  ['/results', ['exams', 'view']],
  ['/notices', ['notices', 'view']],
  ['/events', ['events', 'view']],
  ['/website-builder', ['website', 'view']],
  ['/donations/mine', null],
  ['/donations', ['donations', 'view']],
  ['/hifz/mine', null],
  ['/class-discussions', ['classDiscussions', 'view']],
  ['/hifz', ['hifz', 'view']],
  ['/coaching/sessions', ['tutorPayouts', 'view']],
  ['/coaching/payouts', ['tutorPayouts', 'view']],
  ['/coaching/my-payouts', ['tutorPayouts', 'view']],
  ['/coaching', ['coaching', 'view']],
  ['/reports/builder', ['reportBuilder', 'view']],
  ['/reports', ['reports', 'view']],
  ['/analytics', ['reports', 'view']],
  ['/hr', ['staff', 'view']],
  ['/users', ['staff', 'view']],
  ['/teacher/add', ['staff', 'create']],
  ['/teacher/details', ['staff', 'view']],
  ['/staff-attendance', null],
  ['/staff', ['staff', 'view']],
  ['/settings/trash', ['trash', 'view']],
  ['/settings/properties', ['properties', 'view']],
  ['/settings/custom-fields', ['properties', 'view']],
];

export function routePerm(path: string): Perm | null {
  const p = path.split('?')[0].replace(/\/+$/, '') || '/';
  // Track E: /staff/:userId is a record page any staff member may open for
  // themselves; the server checks own-record vs the staff view right.
  if (/^\/staff\/(?!roles$)[^/]+$/.test(p)) return null;
  let best: [string, Perm | null] | null = null;
  for (const entry of ROUTE_PERMS) {
    const [prefix] = entry;
    if ((p === prefix || p.startsWith(prefix + '/')) && (!best || prefix.length > best[0].length)) best = entry;
  }
  return best ? best[1] : null;
}

/**
 * Sidebar item / route visibility: the item's role list as before, narrowed
 * by the grid; a right ticked beyond the role's default (`elevated`) also
 * opens pages ADMIN may use — exactly what the server allows.
 */
export function canOpen(path: string, roles: readonly string[] | undefined, role: string | undefined, perms: MyPermissions | undefined | null): boolean {
  const roleOk = !roles || (!!role && roles.includes(role));
  const perm = routePerm(path);
  if (!perm || !perms || !perms.governed) return roleOk;
  const [feature, action] = perm;
  if (roleOk) return hasRight(perms.rights, feature, action);
  // B065: a custom role that ADDS any right on this feature (e.g. Exams:
  // Publish for a teacher) opens the feature's ADMIN page as long as the
  // page's own right (usually view) is in the grid — the server then gates
  // each action separately.
  return !!roles?.includes('ADMIN') && hasRight(perms.rights, feature, action) && (perms.elevated?.[feature]?.length ?? 0) > 0;
}

/**
 * A button / action the old code showed to `roles`: narrowed by the grid, and
 * opened by elevation where ADMIN is in `roles` — the same rule as canOpen().
 */
export function allowed(perms: MyPermissions | undefined | null, role: string | undefined, roles: readonly string[] | Set<string>, feature: string, action: RightAction): boolean {
  const list = roles instanceof Set ? [...roles] : roles;
  const roleOk = !!role && list.includes(role);
  if (!perms || !perms.governed) return roleOk;
  if (roleOk) return hasRight(perms.rights, feature, action);
  return list.includes('ADMIN') && hasRight(perms.elevated, feature, action);
}

// ── Grid editing helpers (Settings → Roles & permissions) ───────────────────

export function normalizeRights(input: Rights | undefined): Rights {
  const out: Rights = {};
  for (const f of FEATURES) {
    const v = input?.[f.key];
    if (!v) continue;
    const list = (f.actions as readonly RightAction[]).filter((a) => v.includes(a));
    if (list.length) out[f.key] = list;
  }
  return out;
}

export function toggleRight(rights: Rights, feature: string, action: RightAction, on: boolean): Rights {
  const cur = new Set(rights[feature] ?? []);
  if (on) cur.add(action);
  else cur.delete(action);
  return normalizeRights({ ...rights, [feature]: [...cur] });
}

/** Can this box be ticked for a role (non-elevatable features: only within the default)? */
export function isCellEditable(feature: FeatureDefinition, action: RightAction, defaults: Rights): boolean {
  if (!feature.actions.includes(action)) return false;
  return feature.elevatable !== false || hasRight(defaults, feature.key, action);
}

/** Whole row on/off (only editable cells change). */
export function setRow(rights: Rights, feature: FeatureDefinition, on: boolean, defaults: Rights): Rights {
  let out = rights;
  for (const a of feature.actions) if (isCellEditable(feature, a, defaults)) out = toggleRight(out, feature.key, a, on);
  return out;
}

/** Whole column on/off across visible features. */
export function setColumn(rights: Rights, features: readonly FeatureDefinition[], action: RightAction, on: boolean, defaults: Rights): Rights {
  let out = rights;
  for (const f of features) if (isCellEditable(f, action, defaults)) out = toggleRight(out, f.key, action, on);
  return out;
}

export type TriState = 'all' | 'some' | 'none';
export function rowState(rights: Rights, feature: FeatureDefinition, defaults: Rights): TriState {
  const cells = feature.actions.filter((a) => isCellEditable(feature, a, defaults));
  const on = cells.filter((a) => hasRight(rights, feature.key, a)).length;
  return on === 0 ? 'none' : on === cells.length ? 'all' : 'some';
}
export function columnState(rights: Rights, features: readonly FeatureDefinition[], action: RightAction, defaults: Rights): TriState {
  const cells = features.filter((f) => isCellEditable(f, action, defaults));
  const on = cells.filter((f) => hasRight(rights, f.key, action)).length;
  return cells.length === 0 || on === 0 ? 'none' : on === cells.length ? 'all' : 'some';
}

export function sameRights(a: Rights, b: Rights): boolean {
  return JSON.stringify(normalizeRights(a)) === JSON.stringify(normalizeRights(b));
}

/** Rights added beyond the defaults (shown as "extra" so admins notice them). */
export function isExtra(defaults: Rights, feature: string, action: RightAction, rights: Rights): boolean {
  return hasRight(rights, feature, action) && !hasRight(defaults, feature, action);
}

/** Sidebar-shaped entries (see components/Layout/Sidebar.tsx). */
type NavPermLike =
  | { kind: 'link'; to: string; roles?: readonly string[] }
  | { kind: 'category'; children: { to: string; roles?: readonly string[] }[] };

/**
 * Applies canOpen() to every nav link: items the user can't open are dropped
 * (empty categories too); items opened by elevation lose their role list so
 * the sidebar's own role filter keeps them. No-op for ungoverned users.
 */
export function applyNavPermissions<E extends NavPermLike>(entries: E[], role: string | undefined, perms: MyPermissions | undefined | null): E[] {
  if (!perms || !perms.governed) return entries;
  const out: E[] = [];
  for (const e of entries) {
    if (e.kind === 'link') {
      if (canOpen(e.to, e.roles, role, perms)) out.push({ ...e, roles: undefined });
    } else {
      const children = e.children.filter((c) => canOpen(c.to, c.roles, role, perms)).map((c) => ({ ...c, roles: undefined }));
      if (children.length) out.push({ ...e, children });
    }
  }
  return out;
}
