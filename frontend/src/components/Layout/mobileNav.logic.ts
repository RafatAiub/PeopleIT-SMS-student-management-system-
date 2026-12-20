/**
 * Phone bottom bar (gap review C-mobile) — pure helpers, no React.
 * Tested by components/Layout/__tests__/mobile-nav-logic.test.ts.
 *
 * Which tabs a role gets: Home plus the first two allowed pages from the
 * role's list (main picks first, backups after). "Allowed" is the set of
 * paths the sidebar offers (getNavTargets: role lists + module switches +
 * T6 permissions), so the bar never shows a page the menu hides. Plan locks
 * keep the tab but mark it, like the sidebar's lock.
 */

export type TabIcon =
  | 'home' | 'attendance' | 'fees' | 'students' | 'marks' | 'notices' | 'dues' | 'invoices'
  | 'library' | 'transport' | 'reports' | 'analytics' | 'schools' | 'billing' | 'messages' | 'timetable' | 'family';

export interface TabDef {
  to: string;
  label: string;
  icon: TabIcon;
}

export interface BottomTab extends TabDef {
  locked: boolean;
}

const HOME: TabDef = { to: '/', label: 'Home', icon: 'home' };
const T = {
  attendance: { to: '/attendance', label: 'Attendance', icon: 'attendance' },
  collect: { to: '/fees/collect', label: 'Collect fee', icon: 'fees' },
  feesAdmin: { to: '/fees/collect', label: 'Fees', icon: 'fees' },
  dues: { to: '/fees/dues', label: 'Dues', icon: 'dues' },
  invoices: { to: '/fees', label: 'Invoices', icon: 'invoices' },
  myFees: { to: '/fees', label: 'Fees', icon: 'fees' },
  students: { to: '/students', label: 'Students', icon: 'students' },
  marks: { to: '/results', label: 'Marks', icon: 'marks' },
  results: { to: '/results', label: 'Results', icon: 'marks' },
  notices: { to: '/notices', label: 'Notices', icon: 'notices' },
  messages: { to: '/messages', label: 'Messages', icon: 'messages' },
  library: { to: '/library', label: 'Library', icon: 'library' },
  transport: { to: '/transport', label: 'Transport', icon: 'transport' },
  reports: { to: '/reports', label: 'Reports', icon: 'reports' },
  analytics: { to: '/analytics', label: 'Analytics', icon: 'analytics' },
  timetable: { to: '/timetables', label: 'Timetable', icon: 'timetable' },
  family: { to: '/family/mine', label: 'My family', icon: 'family' },
  lectures: { to: '/lectures', label: 'Lessons', icon: 'timetable' },
  schools: { to: '/super-admin/institutions', label: 'Schools', icon: 'schools' },
  applications: { to: '/super-admin/applications', label: 'Applications', icon: 'students' },
  billing: { to: '/super-admin/billing', label: 'Billing', icon: 'billing' },
} satisfies Record<string, TabDef>;

/** Main picks first, then backups used when a main pick is hidden. */
export const ROLE_TABS: Record<string, TabDef[]> = {
  ADMIN: [T.attendance, T.feesAdmin, T.students, T.notices, T.marks, T.invoices],
  TEACHER: [T.attendance, T.marks, T.notices, T.students, T.messages, T.lectures],
  ACCOUNTANT: [T.collect, T.dues, T.invoices, T.notices, T.attendance],
  STUDENT: [T.myFees, T.results, T.notices, T.attendance, T.timetable, T.messages],
  GUARDIAN: [T.myFees, T.results, T.notices, T.family, T.attendance, T.messages],
  MANAGEMENT: [T.dues, T.reports, T.analytics],
  LIBRARIAN: [T.library, T.notices, T.messages, T.students],
  TRANSPORT_OFFICER: [T.transport, T.notices, T.messages],
  SUPER_ADMIN: [T.schools, T.applications, T.billing],
};

/** Home + two job tabs, plus "More" (gap review: Home, Attendance, Fees, More). */
export const MAX_TABS = 3;

const clean = (p: string) => (p.split('?')[0].replace(/\/+$/, '') || '/');

export function pickBottomTabs(
  role: string | undefined,
  allowed: Iterable<string>,
  isLocked: (to: string) => boolean = () => false,
): BottomTab[] {
  const ok = new Set([...allowed].map(clean));
  const out: BottomTab[] = [{ ...HOME, locked: false }];
  for (const tab of (role && ROLE_TABS[role]) || []) {
    if (out.length >= MAX_TABS) break;
    if (!ok.has(tab.to) || out.some((t) => t.to === tab.to)) continue;
    out.push({ ...tab, locked: isLocked(tab.to) });
  }
  return out;
}

/** Index of the tab owning this path (longest prefix; Home only on "/"), or -1. */
export function activeTabIndex(tabs: { to: string }[], pathname: string): number {
  const p = clean(pathname);
  let best = -1;
  tabs.forEach((t, i) => {
    const hit = t.to === '/' ? p === '/' : p === t.to || p.startsWith(`${t.to}/`);
    if (hit && (best === -1 || t.to.length > tabs[best].to.length)) best = i;
  });
  return best;
}

/** The parent-loop prompt after attendance is saved (null ⇒ nobody absent, no prompt). */
export function absentPromptText(absent: number): { key: string; n: number } | null {
  return absent > 0 ? { key: '{n} absent today — send SMS to their parents?', n: absent } : null;
}
