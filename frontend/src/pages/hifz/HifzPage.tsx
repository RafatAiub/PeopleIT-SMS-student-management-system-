import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs, TabPanel, type TabItem } from '@/components/ui';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import DailyTab from './tabs/DailyTab';
import StudentsTab from './tabs/StudentsTab';
import HalaqasTab from './tabs/HalaqasTab';
import ReportsTab from './tabs/ReportsTab';
import SettingsTab from './tabs/SettingsTab';

// =============================================================================
// T15 Hifz workspace (/hifz). Tabs: Daily, Students, Halaqas, Reports and
// (ADMIN) Settings. Gated by <ProtectedRoute module="islamic.hifz"> in App.tsx.
// =============================================================================

const HifzPage: React.FC = () => {
  const t = useT();
  const role = useAuthStore((s) => s.user?.role);
  const canSetup = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const ids = canSetup ? ['daily', 'students', 'halaqas', 'reports', 'settings'] : ['daily', 'students', 'halaqas', 'reports'];
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab') ?? '';
  const tab = ids.includes(requested) ? requested : 'daily';
  const setTab = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', id); return n; }, { replace: true });
  const tabs: TabItem[] = [
    { id: 'daily', label: t('Daily') },
    { id: 'students', label: t('Students') },
    { id: 'halaqas', label: t('Halaqas') },
    { id: 'reports', label: t('Reports') },
    ...(canSetup ? [{ id: 'settings', label: t('Settings') }] : []),
  ];
  return (
    <div className="space-y-6">
      <PageHeader title={t('Hifz')} description={t('Daily Sabaq, Sabqi and Manzil, para progress and monthly reports.')} className="print:hidden" />
      <div className="overflow-x-auto scrollbar-none -mx-1 px-1 print:hidden">
        <Tabs tabs={tabs} value={tab} onChange={setTab} label={t('Hifz sections')} idPrefix="hifz" />
      </div>
      <TabPanel id={tab} value={tab} idPrefix="hifz">
        {tab === 'daily' && <DailyTab />}
        {tab === 'students' && <StudentsTab />}
        {tab === 'halaqas' && <HalaqasTab />}
        {tab === 'reports' && <ReportsTab />}
        {tab === 'settings' && <SettingsTab />}
      </TabPanel>
    </div>
  );
};

export default HifzPage;
