import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3, Bell, Building2, CalendarDays, ClipboardCheck, CreditCard, FileBarChart, FileSignature,
  GraduationCap, Home, Library, Lock, Menu, MessageSquare, Receipt, Bus, UsersRound, Wallet,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useUiStore } from '@/store/uiStore';
import { useModules } from '@/hooks/useModules';
import { useMyPermissions } from '@/hooks/usePermissions';
import { useEntitlements } from '@/components/saas/saas.api';
import { planFeatureForPath } from '@/components/saas/PlanRouteGate';
import { useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { getNavTargets } from './Sidebar';
import { activeTabIndex, pickBottomTabs, type TabIcon } from './mobileNav.logic';

const ICONS: Record<TabIcon, React.ComponentType<{ className?: string }>> = {
  home: Home,
  attendance: ClipboardCheck,
  fees: Wallet,
  students: GraduationCap,
  marks: FileSignature,
  notices: Bell,
  dues: Receipt,
  invoices: CreditCard,
  library: Library,
  transport: Bus,
  reports: FileBarChart,
  analytics: BarChart3,
  schools: Building2,
  billing: CreditCard,
  messages: MessageSquare,
  timetable: CalendarDays,
  family: UsersRound,
};

const tabClass =
  'flex-1 min-w-0 min-h-14 flex flex-col items-center justify-center gap-0.5 px-1 text-[11px] leading-tight ' +
  'transition-colors duration-150 motion-reduce:transition-none ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ring)]';

/**
 * Phone bottom bar (gap review C-mobile): below md only, four job tabs for
 * the signed-in role plus "More", which opens the existing sidebar drawer.
 * Tabs come from the same list the sidebar shows (role lists, module
 * switches, T6 permissions); plan-locked tabs show a small lock and open the
 * upgrade page like the sidebar does. The layout docks it under the scroll
 * area, so page content never hides behind it.
 */
export const MobileBottomNav: React.FC = () => {
  const t = useT();
  const { pathname } = useLocation();
  const user = useAuthStore((s) => s.user);
  const { mobileMenuOpen, setMobileMenuOpen } = useUiStore();
  const { data: modulesData } = useModules();
  const { data: perms } = useMyPermissions();
  const { data: ent, isEnabled: planHas } = useEntitlements();

  const tabs = React.useMemo(() => {
    if (!user) return [];
    const allowed = getNavTargets(user.role, modulesData?.enabled, perms).map((x) => x.to);
    const locked = (to: string) => {
      if (!ent || user.role === 'SUPER_ADMIN') return false;
      const hit = planFeatureForPath(to);
      return !!hit && !planHas(hit.flag);
    };
    return pickBottomTabs(user.role, allowed, locked);
  }, [user, modulesData?.enabled, perms, ent, planHas]);

  if (!user) return null;
  const active = activeTabIndex(tabs, pathname);

  return (
    <nav
      aria-label={t('Quick navigation')}
      className="md:hidden print:hidden no-print shrink-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-slate-900/95 pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex items-stretch">
        {tabs.map((tab, i) => {
          const Icon = ICONS[tab.icon];
          const isActive = i === active;
          return (
            <li key={tab.to} className="flex-1 min-w-0 flex">
              {/* Plain Link: NavLink's own prefix match would mark /fees and /fees/dues both current. */}
              <Link
                to={tab.to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  tabClass,
                  isActive ? 'text-slate-950 font-semibold dark:text-white' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200',
                )}
              >
                <span
                  className={cn(
                    'relative flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none',
                    isActive && 'bg-[#0a0a0a] text-white dark:bg-white dark:text-[#0a0a0a]',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                  {tab.locked && (
                    <Lock
                      className={cn('absolute -top-0.5 right-1 h-3 w-3 rounded-full p-px', isActive ? 'bg-[#0a0a0a] dark:bg-white' : 'bg-white dark:bg-slate-900')}
                      aria-label={t('Upgrade to unlock')}
                    />
                  )}
                </span>
                <span className="max-w-full truncate">{t(tab.label)}</span>
              </Link>
            </li>
          );
        })}
        <li className="flex-1 min-w-0 flex">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-expanded={mobileMenuOpen}
            aria-haspopup="dialog"
            className={cn(tabClass, 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200')}
          >
            <span className="flex h-7 w-12 items-center justify-center">
              <Menu className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <span>{t('More')}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
};

export default MobileBottomNav;
