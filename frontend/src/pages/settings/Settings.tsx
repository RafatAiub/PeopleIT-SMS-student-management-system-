import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building, Palette, GraduationCap, ShieldCheck, Bell, Globe2, User, Scale, Gauge, Building2, Mail, Puzzle, Trash2, Receipt, Printer, KeyRound, Handshake } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { SettingsTabNav, type SettingsNavItem } from './tabs/SettingsTabNav';
import ProfileTab from './tabs/ProfileTab';
import InstitutionProfileTab from './tabs/InstitutionProfileTab';
import BrandingTab from './tabs/BrandingTab';
import ManageExamsTab from './tabs/ManageExamsTab';
import NotificationsTab from './tabs/NotificationsTab';
import EmailTemplatesTab from './tabs/EmailTemplatesTab';
import LanguageRegionTab from './tabs/LanguageRegionTab';
import SecuritySettings from './SecuritySettings';
import GradingTab from './tabs/GradingTab';
import PlanUsageTab from './tabs/PlanUsageTab';
import BranchesTab from './tabs/BranchesTab';
import ModulesTab from './tabs/ModulesTab';
import { FeeSettingsPanel } from '../fees/studentFees/FeeSettingsPanel'; // P2
import PrintDesignsTab from './print/PrintDesignsTab'; // P3
import { TrashPanel } from './trash/TrashPage';
import PermissionsTab from './permissions/PermissionsTab';
import { useT } from '@/i18n';
import AppointmentsSettingsTab from '../appointments/AppointmentsSettingsTab'; // T9
import { useModuleEnabled } from '@/hooks/useModules';
import GroupSharingCard from './tabs/GroupSharingCard'; // school-groups

type TabId = 'profile' | 'branding' | 'exams' | 'grading' | 'security' | 'notifications' | 'email-templates' | 'locale' | 'plan' | 'branches' | 'modules' | 'trash' | 'fees' | 'print' | 'permissions' | 'appointments';

const Settings = () => {
  const t = useT();
  const { user } = useAuthStore();
  // A super admin with no school selected gets the personal tabs (profile, security, notifications,
  // language); the school tabs need a school (audit 2026-12-23: they crashed with "Something went wrong").
  const isAdmin = user?.role === 'ADMIN' || (user?.role === 'SUPER_ADMIN' && Boolean(user?.institutionId));
  // Plan & branches are tenant-scoped — hidden for a Super Admin with no institution selected.
  const hasTenant = isAdmin && Boolean(user?.institutionId);
  const appointmentsOn = useModuleEnabled('appointments'); // T9

  // The non-admin "Profile" tab shows the user's school; a super admin with no school has none.
  const noSchool = user?.role === 'SUPER_ADMIN' && !user?.institutionId;
  const allItems: SettingsNavItem[] = isAdmin
    ? [
        { id: 'profile', label: t('Institution Profile'), icon: <Building className="w-5 h-5" /> },
        { id: 'branding', label: 'Branding', icon: <Palette className="w-5 h-5" /> },
        { id: 'exams', label: t('Manage Exams'), icon: <GraduationCap className="w-5 h-5" /> },
        { id: 'grading', label: 'Grading', icon: <Scale className="w-5 h-5" /> },
        { id: 'security', label: 'Security', icon: <ShieldCheck className="w-5 h-5" /> },
        { id: 'notifications', label: 'Notifications', icon: <Bell className="w-5 h-5" /> },
        { id: 'email-templates', label: 'Email templates', icon: <Mail className="w-5 h-5" /> },
        { id: 'locale', label: t('Language & Region'), icon: <Globe2 className="w-5 h-5" /> },
        ...(hasTenant
          ? [
              { id: 'branches', label: t('Branches'), icon: <Building2 className="w-5 h-5" /> },
              { id: 'permissions', label: t('Roles & permissions'), icon: <KeyRound className="w-5 h-5" /> },
              { id: 'modules', label: 'Modules', icon: <Puzzle className="w-5 h-5" /> },
              { id: 'fees', label: 'Fees', icon: <Receipt className="w-5 h-5" /> },
              { id: 'print', label: t('Print designs'), icon: <Printer className="w-5 h-5" /> }, // P3
              ...(appointmentsOn ? [{ id: 'appointments', label: 'Appointments', icon: <Handshake className="w-5 h-5" /> }] : []), // T9
              { id: 'plan', label: t('Plan & usage'), icon: <Gauge className="w-5 h-5" /> },
              { id: 'trash', label: 'Trash', icon: <Trash2 className="w-5 h-5" /> },
            ]
          : []),
      ]
    : [
        { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
        { id: 'security', label: 'Security', icon: <ShieldCheck className="w-5 h-5" /> },
        { id: 'notifications', label: 'Notifications', icon: <Bell className="w-5 h-5" /> },
        { id: 'locale', label: t('Language & Region'), icon: <Globe2 className="w-5 h-5" /> },
      ];
  const items = noSchool ? allItems.filter((i) => i.id !== 'profile') : allItems;

  // `?tab=` deep link (e.g. from the onboarding checklist); unknown ids fall back to profile.
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<TabId>(
    items.some((i) => i.id === requestedTab) ? (requestedTab as TabId) : (items[0].id as TabId)
  );
  // Follow later ?tab= changes too (e.g. the sidebar's "Roles & permissions" link while already here).
  React.useEffect(() => {
    if (requestedTab && items.some((i) => i.id === requestedTab)) setActiveTab(requestedTab as TabId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTab]);

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Settings"
        description={
          isAdmin
            ? t('Manage institution profile, branding, exams, security and preferences.')
            : t('Manage your profile, security and preferences.')
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="md:col-span-1">
          <SettingsTabNav items={items} value={activeTab} onChange={(id) => setActiveTab(id as TabId)} />
        </div>

        <div className="md:col-span-3">
          <div className="glass-card p-6 rounded-2xl border border-slate-200 dark:border-white/5">
            {/* school-groups: invitations to share summary numbers (the school's own ADMIN only) */}
            {activeTab === 'profile' && user?.role === 'ADMIN' && <GroupSharingCard enabled />}
            {activeTab === 'profile' && !noSchool && (isAdmin ? <InstitutionProfileTab /> : <ProfileTab />)}
            {activeTab === 'branding' && isAdmin && <BrandingTab />}
            {activeTab === 'exams' && isAdmin && <ManageExamsTab />}
            {activeTab === 'grading' && isAdmin && <GradingTab />}
            {activeTab === 'security' && <SecuritySettings />}
            {activeTab === 'notifications' && <NotificationsTab />}
            {activeTab === 'email-templates' && isAdmin && <EmailTemplatesTab />}
            {activeTab === 'locale' && <LanguageRegionTab />}
            {activeTab === 'branches' && hasTenant && <BranchesTab />}
            {activeTab === 'plan' && hasTenant && <PlanUsageTab />}
            {activeTab === 'modules' && hasTenant && <ModulesTab />}
            {activeTab === 'print' && hasTenant && <PrintDesignsTab />}
            {activeTab === 'appointments' && hasTenant && <AppointmentsSettingsTab />}
            {activeTab === 'fees' && hasTenant && <FeeSettingsPanel canEdit={user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'} />}
            {activeTab === 'trash' && hasTenant && <TrashPanel />}
            {activeTab === 'permissions' && hasTenant && <PermissionsTab />}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
