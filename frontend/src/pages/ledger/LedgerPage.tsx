import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs, TabPanel, type TabItem } from '@/components/ui';
import { useT } from '@/i18n';
import OverviewTab from './tabs/OverviewTab';
import EntriesTab from './tabs/EntriesTab';
import ReportsTab from './tabs/ReportsTab';
import { AccountsTab, CategoriesTab, SettingsTab } from './tabs/SetupTabs';

// =============================================================================
// T8 General ledger — admin/accountant workspace (/ledger). One chronological
// view of all the school's money: fees, donations, salaries, SMS packs, stock
// purchases and manual income/expenses, per account (cash, bank, bKash…).
// =============================================================================

const TAB_IDS = ['overview', 'expenses', 'income', 'transfers', 'reports', 'accounts', 'categories', 'settings'] as const;
type TabId = (typeof TAB_IDS)[number];

const LedgerPage: React.FC = () => {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: TabId = (TAB_IDS as readonly string[]).includes(requested ?? '') ? (requested as TabId) : 'overview';
  const setTab = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', id); return n; }, { replace: true });

  const tabs: TabItem[] = [
    { id: 'overview', label: t('Overview') },
    { id: 'expenses', label: t('Expenses') },
    { id: 'income', label: t('Other income') },
    { id: 'transfers', label: t('Transfers') },
    { id: 'reports', label: t('Reports') },
    { id: 'accounts', label: t('Accounts') },
    { id: 'categories', label: t('Categories') },
    { id: 'settings', label: t('Settings') },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Accounts & ledger')}
        description={t('All money in and out — fees, donations, salaries, expenses — by cash, bank and bKash/Nagad, with cash book and income vs expense.')}
      />
      <div className="overflow-x-auto scrollbar-none -mx-1 px-1">
        <Tabs tabs={tabs} value={tab} onChange={setTab} label={t('Ledger sections')} idPrefix="ledger" />
      </div>
      <TabPanel id={tab} value={tab} idPrefix="ledger">
        {tab === 'overview' && <OverviewTab onOpen={setTab} />}
        {tab === 'expenses' && <EntriesTab kind="EXPENSE" />}
        {tab === 'income' && <EntriesTab kind="INCOME" />}
        {tab === 'transfers' && <EntriesTab kind="TRANSFER" />}
        {tab === 'reports' && <ReportsTab />}
        {tab === 'accounts' && <AccountsTab />}
        {tab === 'categories' && <CategoriesTab />}
        {tab === 'settings' && <SettingsTab />}
      </TabPanel>
    </div>
  );
};

export default LedgerPage;
