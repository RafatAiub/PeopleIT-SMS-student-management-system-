import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { useEntitlements } from './saas.api';
import { UpgradePage } from './UpgradePage';

/**
 * Pages each plan feature covers (2026-12-19 free plan). The server blocks the
 * APIs with requireFeature; this shows the upgrade page instead of a page full
 * of errors. Longest prefix wins; super-admins are never gated.
 */
export const PLAN_ROUTE_FEATURES: Array<{ prefix: string; flag: string; label: string }> = [
  { prefix: '/fees', flag: 'fees', label: 'Fees & billing' },
  { prefix: '/exams', flag: 'exams', label: 'Exams & results' },
  { prefix: '/results', flag: 'exams', label: 'Exams & results' },
  { prefix: '/website-builder', flag: 'website', label: 'School website' },
  { prefix: '/communication/campaigns', flag: 'campaigns', label: 'Message campaigns' },
  { prefix: '/sms', flag: 'sms', label: 'SMS messaging' },
  { prefix: '/ai-insights', flag: 'ai', label: 'AI assistant' },
  { prefix: '/ai', flag: 'ai', label: 'AI assistant' },
  // Must match the server's requireFeature locks (review fix).
  { prefix: '/library', flag: 'library', label: 'Library' },
  { prefix: '/transport', flag: 'transport', label: 'Transport' },
  { prefix: '/hr', flag: 'hr', label: 'HR & payroll' },
  { prefix: '/inventory', flag: 'inventory', label: 'Inventory' },
  { prefix: '/admissions/enquiries', flag: 'admissions_crm', label: 'Admissions CRM' },
  { prefix: '/admissions/tasks', flag: 'admissions_crm', label: 'Admissions CRM' },
  { prefix: '/analytics', flag: 'analytics', label: 'Analytics' },
  { prefix: '/qr', flag: 'qr_attendance', label: 'QR attendance' },
  { prefix: '/developer', flag: 'api_access', label: 'API access' },
];

export function planFeatureForPath(pathname: string): { flag: string; label: string } | null {
  const hit = PLAN_ROUTE_FEATURES.filter((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)).sort(
    (a, b) => b.prefix.length - a.prefix.length,
  )[0];
  return hit ? { flag: hit.flag, label: hit.label } : null;
}

export const PlanRouteGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const role = useAuthStore((s) => s.user?.role);
  const { data, isLoading, isEnabled } = useEntitlements();
  const hit = planFeatureForPath(pathname);
  if (!hit || role === 'SUPER_ADMIN') return <>{children}</>;
  // Wait for the plan before opening a gated page, so a locked page never
  // mounts and fires requests the server refuses. Fail open on errors: the
  // server is the real gate.
  if (isLoading) return null;
  if (!data || isEnabled(hit.flag)) return <>{children}</>;
  return <UpgradePage flag={hit.flag} label={hit.label} />;
};

export default PlanRouteGate;
