import React from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Checkbox, ErrorState, Input, Modal, Select, SkeletonText, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { useT } from '@/i18n';
import {
  ACCOUNT_TYPES, ACCOUNT_TYPE_LABEL, apiErrorMessage, useAccounts, useCategories, useDeleteAccount, useDeleteCategory, useLedgerSettings, useSaveAccount,
  useSaveCategory, useSaveSettings, type Account, type AccountType, type Category,
} from '../ledger.api';
import { Money, fmtDay, useBi, useIsLedgerAdmin } from '../shared';

/* ── Accounts ───────────────────────────────────────────────────────────── */

const METHOD_HINT = 'CASH, BANK, BANK_TRANSFER, CHEQUE, BKASH, BKASH_PERSONAL, NAGAD, NAGAD_PERSONAL, SSLCOMMERZ, GATEWAY';

const AccountModal: React.FC<{ account: Account | null; isOpen: boolean; onClose: () => void }> = ({ account, isOpen, onClose }) => {
  const t = useT();
  const save = useSaveAccount();
  const init = React.useCallback(() => ({
    name: account?.name ?? '',
    nameBn: account?.nameBn ?? '',
    type: (account?.type ?? 'BANK') as AccountType,
    provider: account?.provider ?? '',
    walletKind: account?.walletKind ?? '',
    accountNumber: account?.accountNumber ?? '',
    methods: (account?.methods ?? []).join(', '),
    openingBalance: account ? String(account.openingBalance) : '0',
    openingDate: account?.openingDate ?? '',
    isActive: account?.isActive ?? true,
  }), [account]);
  const [f, setF] = React.useState(init);
  React.useEffect(() => { if (isOpen) setF(init()); }, [isOpen, init]);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name: f.name.trim(),
      nameBn: f.nameBn.trim() || null,
      type: f.type,
      provider: f.provider.trim() || null,
      walletKind: f.type === 'MOBILE_WALLET' && f.walletKind ? f.walletKind : null,
      accountNumber: f.accountNumber.trim() || null,
      methods: f.methods.split(/[,\s]+/).map((m) => m.trim()).filter(Boolean),
      openingBalance: Number(f.openingBalance || 0),
      openingDate: f.openingDate || null,
      isActive: f.isActive,
    };
    save.mutate({ id: account?.id, body }, { onSuccess: () => { toast.success(t('Account saved')); onClose(); }, onError: (err) => toast.error(apiErrorMessage(err, t('Could not save the account'))) });
  };
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={account ? t('Edit account') : t('Add account')} size="lg"
      footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button><Button type="submit" form="ledger-account-form" isLoading={save.isPending}>{t('Save')}</Button></div>}>
      <form id="ledger-account-form" onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label={t('Name')} required maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} />
        <Input label={t('Name (Bangla)')} maxLength={80} value={f.nameBn} onChange={(e) => set({ nameBn: e.target.value })} />
        <Select label={t('Type')} value={f.type} onChange={(e) => set({ type: e.target.value as AccountType })} options={ACCOUNT_TYPES.map((x) => ({ value: x, label: t(ACCOUNT_TYPE_LABEL[x]) }))} />
        <Input label={f.type === 'MOBILE_WALLET' ? t('Provider (bKash, Nagad, Rocket…)') : t('Bank / provider (optional)')} maxLength={60} value={f.provider} onChange={(e) => set({ provider: e.target.value })} />
        {f.type === 'MOBILE_WALLET' && (
          <Select label={t('Wallet kind')} value={f.walletKind} onChange={(e) => set({ walletKind: e.target.value as typeof f.walletKind })}
            options={[{ value: '', label: '—' }, { value: 'PERSONAL', label: t('Personal') }, { value: 'MERCHANT', label: t('Merchant') }]} />
        )}
        <Input label={t('Account / wallet number (optional)')} maxLength={60} value={f.accountNumber} onChange={(e) => set({ accountNumber: e.target.value })} />
        <Input label={t('Opening balance (BDT)')} type="number" step="0.01" value={f.openingBalance} onChange={(e) => set({ openingBalance: e.target.value })} />
        <Input label={t('Opening balance date')} type="date" value={f.openingDate} onChange={(e) => set({ openingDate: e.target.value })}
          helperText={t('Money before this date is not counted in this account’s balance. Leave empty to count everything.')} />
        <Input label={t('Payment methods routed here')} value={f.methods} onChange={(e) => set({ methods: e.target.value })} containerClassName="sm:col-span-2"
          helperText={t('Fee, donation and SMS payments with these methods land in this account. Examples: {m}', { m: METHOD_HINT })} />
        <Checkbox label={t('Active')} checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
      </form>
    </Modal>
  );
};

export const AccountsTab: React.FC = () => {
  const t = useT();
  const bi = useBi();
  const q = useAccounts();
  const del = useDeleteAccount();
  const [editing, setEditing] = React.useState<Account | null>(null);
  const [adding, setAdding] = React.useState(false);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300 flex-1 min-w-60">{t('Where the school keeps money. Each payment method (cash, bank, bKash…) is routed to one account; payroll and stock purchases use the default account.')}</p>
        <Button leftIcon={<Plus className="w-4 h-4" />} onClick={() => setAdding(true)}>{t('Add account')}</Button>
      </div>
      {q.isLoading ? <SkeletonText lines={5} /> : q.isError || !q.data ? <ErrorState title={t('Could not load accounts')} onRetry={() => q.refetch()} /> : (
        <div className="overflow-x-auto">
          <Table>
            <TableHead><tr>
              <TableHeaderCell>{t('Account')}</TableHeaderCell><TableHeaderCell>{t('Payment methods')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('Opening')}</TableHeaderCell><TableHeaderCell className="text-right">{t('Balance')}</TableHeaderCell>
              <TableHeaderCell><span className="sr-only">{t('Actions')}</span></TableHeaderCell>
            </tr></TableHead>
            <tbody>
              {q.data.map((a, i) => (
                <TableRow key={a.id} index={i}>
                  <TableCell>
                    <span className="font-medium">{bi(a.name, a.nameBn)}</span>
                    <span className="flex flex-wrap gap-1 mt-1">
                      <Badge variant="neutral">{t(ACCOUNT_TYPE_LABEL[a.type])}</Badge>
                      {a.walletKind && <Badge variant="neutral">{t(a.walletKind === 'MERCHANT' ? 'Merchant' : 'Personal')}</Badge>}
                      {a.isDefault && <Badge variant="primary">{t('Default')}</Badge>}
                      {!a.isActive && <Badge variant="warning">{t('Inactive')}</Badge>}
                    </span>
                    {a.accountNumber && <span className="block text-xs text-slate-500 mt-0.5">{a.accountNumber}</span>}
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 dark:text-slate-300 max-w-56">{a.methods.join(', ') || '—'}</TableCell>
                  <TableCell className="text-right whitespace-nowrap"><Money value={a.openingBalance} />{a.openingDate && <span className="block text-xs text-slate-500">{fmtDay(a.openingDate)}</span>}</TableCell>
                  <TableCell className={`text-right font-semibold ${a.balance < 0 ? 'text-rose-700 dark:text-rose-300' : ''}`}><Money value={a.balance} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={t('Edit')} onClick={() => setEditing(a)}><Pencil className="w-4 h-4" /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label={t('Delete')} onClick={() => window.confirm(t('Delete this account?')) && del.mutate(a.id, { onSuccess: () => toast.success(t('Account deleted')), onError: (err) => toast.error(apiErrorMessage(err, t('Could not delete'))) })}><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </div>
      )}
      <AccountModal account={editing} isOpen={adding || !!editing} onClose={() => { setAdding(false); setEditing(null); }} />
    </div>
  );
};

/* ── Categories ─────────────────────────────────────────────────────────── */

const CategoryModal: React.FC<{ category: Category | null; type: 'INCOME' | 'EXPENSE'; isOpen: boolean; onClose: () => void }> = ({ category, type, isOpen, onClose }) => {
  const t = useT();
  const save = useSaveCategory();
  const [name, setName] = React.useState('');
  const [nameBn, setNameBn] = React.useState('');
  const [active, setActive] = React.useState(true);
  React.useEffect(() => { if (isOpen) { setName(category?.name ?? ''); setNameBn(category?.nameBn ?? ''); setActive(category?.isActive ?? true); } }, [isOpen, category]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = { name: name.trim(), nameBn: nameBn.trim() || null, isActive: active, ...(category ? {} : { type }) };
    save.mutate({ id: category?.id, body }, { onSuccess: () => { toast.success(t('Category saved')); onClose(); }, onError: (err) => toast.error(apiErrorMessage(err, t('Could not save the category'))) });
  };
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={category ? t('Edit category') : type === 'INCOME' ? t('Add income category') : t('Add expense category')}
      footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button><Button type="submit" form="ledger-cat-form" isLoading={save.isPending}>{t('Save')}</Button></div>}>
      <form id="ledger-cat-form" onSubmit={submit} className="grid gap-4">
        <Input label={t('Name')} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Input label={t('Name (Bangla)')} maxLength={80} value={nameBn} onChange={(e) => setNameBn(e.target.value)} />
        <Checkbox label={t('Active')} checked={active} onChange={(e) => setActive(e.target.checked)} />
      </form>
    </Modal>
  );
};

export const CategoriesTab: React.FC = () => {
  const t = useT();
  const bi = useBi();
  const q = useCategories();
  const del = useDeleteCategory();
  const [modal, setModal] = React.useState<{ type: 'INCOME' | 'EXPENSE'; category: Category | null } | null>(null);
  if (q.isLoading) return <SkeletonText lines={6} />;
  if (q.isError || !q.data) return <ErrorState title={t('Could not load categories')} onRetry={() => q.refetch()} />;
  const list = (type: 'INCOME' | 'EXPENSE') => (
    <Card>
      <CardHeader title={type === 'INCOME' ? t('Income categories') : t('Expense categories')}
        actions={<Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setModal({ type, category: null })}>{t('Add')}</Button>} />
      <ul className="divide-y divide-slate-100 dark:divide-white/6 mt-3">
        {q.data!.categories.filter((c) => c.type === type).map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
            <span className="min-w-0">
              <span className={`font-medium ${c.isActive ? '' : 'text-slate-400 line-through'}`}>{bi(c.name, c.nameBn)}</span>
              {c.nameBn && <span className="block text-xs text-slate-500">{c.nameBn === bi(c.name, c.nameBn) ? c.name : c.nameBn}</span>}
            </span>
            <span className="flex items-center gap-1 shrink-0">
              {c.entryCount > 0 && <span className="text-xs text-slate-500">{t('{n} entries', { n: c.entryCount })}</span>}
              <Button size="icon-sm" variant="ghost" aria-label={t('Edit')} onClick={() => setModal({ type, category: c })}><Pencil className="w-4 h-4" /></Button>
              <Button size="icon-sm" variant="ghost" aria-label={t('Delete')} onClick={() => window.confirm(t('Delete this category?')) && del.mutate(c.id, { onSuccess: () => toast.success(t('Category deleted')), onError: (err) => toast.error(apiErrorMessage(err, t('Could not delete'))) })}><Trash2 className="w-4 h-4" /></Button>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">{list('EXPENSE')}{list('INCOME')}</div>
      <Card>
        <CardHeader title={t('Automatic categories')} description={t('Money from other modules is grouped under these and can’t be edited here.')} />
        <ul className="flex flex-wrap gap-2 mt-3">
          {q.data.system.filter((s) => s.key !== 'sys:uncategorised').map((s) => <li key={s.key}><Badge variant="neutral">{bi(s.en, s.bn)}</Badge></li>)}
        </ul>
      </Card>
      <CategoryModal category={modal?.category ?? null} type={modal?.type ?? 'EXPENSE'} isOpen={!!modal} onClose={() => setModal(null)} />
    </div>
  );
};

/* ── Settings ───────────────────────────────────────────────────────────── */

export const SettingsTab: React.FC = () => {
  const t = useT();
  const bi = useBi();
  const isAdmin = useIsLedgerAdmin();
  const s = useLedgerSettings();
  const accounts = useAccounts();
  const save = useSaveSettings();
  const [lock, setLock] = React.useState('');
  const [approval, setApproval] = React.useState(false);
  const [def, setDef] = React.useState('');
  React.useEffect(() => {
    if (s.data) { setLock(s.data.lockBeforeDate ?? ''); setApproval(s.data.requireExpenseApproval); setDef(s.data.defaultAccountId ?? ''); }
  }, [s.data]);
  if (s.isLoading) return <SkeletonText lines={5} />;
  if (s.isError || !s.data) return <ErrorState title={t('Could not load settings')} onRetry={() => s.refetch()} />;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate({ lockBeforeDate: lock || null, requireExpenseApproval: approval, defaultAccountId: def || null }, {
      onSuccess: () => toast.success(t('Ledger settings saved')),
      onError: (err) => toast.error(apiErrorMessage(err, t('Could not save settings'))),
    });
  };
  return (
    <Card className="max-w-2xl">
      <CardHeader title={t('Ledger settings')} description={isAdmin ? undefined : t('Only an admin can change these.')} />
      <form onSubmit={submit} className="grid gap-5 mt-4">
        <Input label={t('Lock the books before')} type="date" value={lock} disabled={!isAdmin} onChange={(e) => setLock(e.target.value)}
          helperText={t('Month close: entries dated before this day can’t be added, edited or deleted by accountants. Admins still can. Leave empty for no lock.')} />
        <Checkbox label={t('Expenses need admin approval')} description={t('Expenses added by accountants count only after an admin approves them.')} checked={approval} disabled={!isAdmin} onChange={(e) => setApproval(e.target.checked)} />
        <Select label={t('Default account')} value={def} disabled={!isAdmin} onChange={(e) => setDef(e.target.value)}
          helperText={t('Used for money with no payment method: salaries, fund payouts, stock purchases and manual SMS packs.')}
          options={(accounts.data ?? []).map((a) => ({ value: a.id, label: bi(a.name, a.nameBn) }))} />
        {isAdmin && <div><Button type="submit" isLoading={save.isPending}>{t('Save')}</Button></div>}
      </form>
    </Card>
  );
};
