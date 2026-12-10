import React from 'react';
import toast from 'react-hot-toast';
import { Check, ExternalLink, Lock, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { Badge, Button, ErrorState, Input, Modal, Select, SkeletonText, Table, TableCell, TableHead, TableHeaderCell, TableRow, Textarea } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useT } from '@/i18n';
import {
  apiErrorMessage, useAccounts, useApproveEntry, useCategories, useDeleteEntry, useEntries, useLedgerOptions, useLedgerSettings, useRejectEntry,
  useRestoreEntry, useSaveEntry, type Entry, type EntryKind, type EntryStatus,
} from '../ledger.api';
import { Money, fmtDay, todayDay, useBi, useIsLedgerAdmin } from '../shared';
import FileLink from '@/components/common/FileLink';
import FileUrlField from '@/components/common/FileUrlField';

const TITLES: Record<EntryKind, { add: string; edit: string; empty: string; emptyHint: string }> = {
  EXPENSE: { add: 'Add expense', edit: 'Edit expense', empty: 'No expenses yet', emptyHint: 'Record rent, bills, repairs and other spending. Salaries, SMS packs and stock purchases are added automatically from their modules.' },
  INCOME: { add: 'Add income', edit: 'Edit income', empty: 'No other income yet', emptyHint: 'Record income that is not a fee or donation, e.g. form sales, grants, hall rent. Fees and donations are added automatically.' },
  TRANSFER: { add: 'Add transfer', edit: 'Edit transfer', empty: 'No transfers yet', emptyHint: 'Record money moved between your accounts, e.g. cash deposited to the bank or a bKash cash-out.' },
};

const STATUS_VARIANT: Record<EntryStatus, 'success' | 'warning' | 'danger'> = { APPROVED: 'success', PENDING: 'warning', REJECTED: 'danger' };
const STATUS_LABEL: Record<EntryStatus, string> = { APPROVED: 'Approved', PENDING: 'Waiting for approval', REJECTED: 'Rejected' };

export const EntryModal: React.FC<{ kind: EntryKind; entry: Entry | null; isOpen: boolean; onClose: () => void }> = ({ kind, entry, isOpen, onClose }) => {
  const t = useT();
  const bi = useBi();
  const accounts = useAccounts();
  const cats = useCategories();
  const opts = useLedgerOptions();
  const save = useSaveEntry();
  const init = React.useCallback(
    () => ({
      date: entry?.date ?? todayDay(),
      amount: entry ? String(entry.amount) : '',
      accountId: entry?.accountId ?? '',
      toAccountId: entry?.toAccountId ?? '',
      categoryId: entry?.categoryId ?? '',
      branchId: entry?.branchId ?? '',
      party: entry?.party ?? '',
      reference: entry?.reference ?? '',
      attachmentUrl: entry?.attachmentUrl ?? '',
      note: entry?.note ?? '',
    }),
    [entry],
  );
  const [f, setF] = React.useState(init);
  React.useEffect(() => { if (isOpen) setF(init()); }, [isOpen, init]);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  const activeAccounts = (accounts.data ?? []).filter((a) => a.isActive || a.id === f.accountId || a.id === f.toAccountId);
  const catType = kind === 'INCOME' ? 'INCOME' : 'EXPENSE';
  const activeCats = (cats.data?.categories ?? []).filter((c) => c.type === catType && (c.isActive || c.id === f.categoryId));
  const accountId = f.accountId || activeAccounts.find((a) => a.type === 'CASH')?.id || activeAccounts[0]?.id || '';
  const toAccountId = f.toAccountId || activeAccounts.find((a) => a.id !== accountId)?.id || '';
  const categoryId = f.categoryId || activeCats[0]?.id || '';
  const branches = opts.data?.branches ?? [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {
      date: f.date,
      amount: Number(f.amount),
      accountId,
      branchId: f.branchId || null,
      party: f.party || null,
      reference: f.reference || null,
      attachmentUrl: f.attachmentUrl || null,
      note: f.note || null,
      ...(kind === 'TRANSFER' ? { toAccountId } : { categoryId }),
    };
    if (!entry) body.kind = kind;
    save.mutate(
      { id: entry?.id, body },
      {
        onSuccess: (r) => { toast.success(r?.status === 'PENDING' ? t('Saved. Waiting for admin approval') : t('Saved')); onClose(); },
        onError: (err) => toast.error(apiErrorMessage(err, t('Could not save'))),
      },
    );
  };

  const accountOptions = activeAccounts.map((a) => ({ value: a.id, label: bi(a.name, a.nameBn) }));
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t(entry ? TITLES[kind].edit : TITLES[kind].add)} size="lg"
      footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button><Button type="submit" form="ledger-entry-form" isLoading={save.isPending}>{t('Save')}</Button></div>}>
      <form id="ledger-entry-form" onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label={t('Date')} type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        <Input label={t('Amount (BDT)')} type="number" min="0.01" step="0.01" required inputMode="decimal" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        {kind === 'TRANSFER' ? (
          <>
            <Select label={t('From account')} value={accountId} onChange={(e) => set({ accountId: e.target.value })} options={accountOptions} />
            <Select label={t('To account')} value={toAccountId} onChange={(e) => set({ toAccountId: e.target.value })} options={accountOptions.filter((o) => o.value !== accountId)} />
          </>
        ) : (
          <>
            <Select label={t('Category')} value={categoryId} onChange={(e) => set({ categoryId: e.target.value })} options={activeCats.map((c) => ({ value: c.id, label: bi(c.name, c.nameBn) }))} />
            <Select label={kind === 'EXPENSE' ? t('Paid from') : t('Received in')} value={accountId} onChange={(e) => set({ accountId: e.target.value })} options={accountOptions} />
            <Input label={kind === 'EXPENSE' ? t('Vendor / paid to') : t('Received from')} value={f.party} maxLength={120} onChange={(e) => set({ party: e.target.value })} />
          </>
        )}
        <Input label={t('Reference (voucher, slip, trx ID)')} value={f.reference} maxLength={120} onChange={(e) => set({ reference: e.target.value })} />
        {branches.length > 1 && (
          <Select label={t('Branch')} value={f.branchId} onChange={(e) => set({ branchId: e.target.value })} options={[{ value: '', label: t('All / not specific') }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
        )}
        {kind !== 'TRANSFER' && (
          <div className="sm:col-span-2"><FileUrlField label={t('Attachment (receipt / bill)')} value={f.attachmentUrl} onChange={(u) => set({ attachmentUrl: u })} purpose="ledger_attachment" allowLink /></div>
        )}
        <Textarea label={t('Note (optional)')} rows={2} maxLength={1000} value={f.note} onChange={(e) => set({ note: e.target.value })} containerClassName="sm:col-span-2" />
      </form>
    </Modal>
  );
};

const EntriesTab: React.FC<{ kind: EntryKind }> = ({ kind }) => {
  const t = useT();
  const bi = useBi();
  const isAdmin = useIsLedgerAdmin();
  const settings = useLedgerSettings();
  const [view, setView] = React.useState<'all' | 'pending' | 'deleted'>('all');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const q = useEntries({ kind, status: view === 'pending' ? 'PENDING' : '', deleted: view === 'deleted', from: from || undefined, to: to || undefined, search: search || undefined, page, pageSize: 25 });
  const del = useDeleteEntry();
  const restore = useRestoreEntry();
  const approve = useApproveEntry();
  const reject = useRejectEntry();
  const [editing, setEditing] = React.useState<Entry | null>(null);
  const [adding, setAdding] = React.useState(false);
  const approvalOn = kind === 'EXPENSE' && settings.data?.requireExpenseApproval;
  const onErr = (fallback: string) => (err: unknown) => toast.error(apiErrorMessage(err, t(fallback)));

  const views: Array<{ id: typeof view; label: string }> = [
    { id: 'all', label: t('All') },
    ...(kind === 'EXPENSE' ? [{ id: 'pending' as const, label: t('Waiting for approval') }] : []),
    { id: 'deleted', label: t('Deleted') },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5" role="group" aria-label={t('Show')}>
          {views.map((v) => (
            <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => { setView(v.id); setPage(1); }}
              className={`px-3 py-1.5 text-sm rounded-md ${view === v.id ? 'bg-primary-50 text-primary-700 dark:bg-primary-500/15 dark:text-primary-300 font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>{v.label}</button>
          ))}
        </div>
        <Input type="date" label={t('From')} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} containerClassName="w-40" />
        <Input type="date" label={t('To')} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} containerClassName="w-40" />
        <Input label={t('Search')} placeholder={t('Vendor, reference, note')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} containerClassName="w-full sm:w-56" />
        <Button className="sm:ml-auto" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setAdding(true)}>{t(TITLES[kind].add)}</Button>
      </div>
      {approvalOn && !isAdmin && <p className="text-xs text-slate-500 dark:text-slate-400">{t('Expenses you add wait for an admin to approve them before they count.')}</p>}
      {settings.data?.lockBeforeDate && (
        <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1"><Lock className="w-3 h-3" />{t('Books are locked before {d}. Only an admin can change older entries.', { d: fmtDay(settings.data.lockBeforeDate) })}</p>
      )}

      {q.isLoading ? <SkeletonText lines={6} /> : q.isError ? <ErrorState title={t('Could not load entries')} onRetry={() => q.refetch()} /> : (q.data?.items.length ?? 0) === 0 ? (
        <EmptyState title={view === 'deleted' ? t('Nothing deleted') : view === 'pending' ? t('Nothing waiting for approval') : t(TITLES[kind].empty)} description={view === 'all' ? t(TITLES[kind].emptyHint) : undefined} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHead><tr>
                <TableHeaderCell>{t('Date')}</TableHeaderCell>
                <TableHeaderCell>{kind === 'TRANSFER' ? t('From → To') : t('Category')}</TableHeaderCell>
                {kind !== 'TRANSFER' && <TableHeaderCell>{t('Account')}</TableHeaderCell>}
                <TableHeaderCell>{t('Details')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('Amount')}</TableHeaderCell>
                <TableHeaderCell><span className="sr-only">{t('Actions')}</span></TableHeaderCell>
              </tr></TableHead>
              <tbody>
                {q.data!.items.map((e, i) => (
                  <TableRow key={e.id} index={i}>
                    <TableCell className="whitespace-nowrap">{fmtDay(e.date)}{e.locked && <Lock className="inline w-3 h-3 ml-1 text-slate-400" aria-label={t('Locked')} />}</TableCell>
                    <TableCell>
                      {kind === 'TRANSFER' ? <span>{bi(e.account.name, e.account.nameBn)} → {e.toAccount ? bi(e.toAccount.name, e.toAccount.nameBn) : '—'}</span> : <span className="font-medium">{e.category ? bi(e.category.name, e.category.nameBn) : '—'}</span>}
                      {e.status !== 'APPROVED' && <span className="block mt-1"><Badge variant={STATUS_VARIANT[e.status]} dot>{t(STATUS_LABEL[e.status])}</Badge></span>}
                      {e.rejectReason && <span className="block text-xs text-rose-700 dark:text-rose-300">{e.rejectReason}</span>}
                    </TableCell>
                    {kind !== 'TRANSFER' && <TableCell>{bi(e.account.name, e.account.nameBn)}</TableCell>}
                    <TableCell className="max-w-64">
                      <span className="block truncate">{[e.party, e.reference].filter(Boolean).join(' · ') || '—'}</span>
                      {e.note && <span className="block text-xs text-slate-500 truncate">{e.note}</span>}
                      {e.attachmentUrl && <FileLink href={e.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 dark:text-primary-400 hover:underline"><ExternalLink className="w-3 h-3" />{t('Attachment')}</FileLink>}
                    </TableCell>
                    <TableCell className="text-right font-semibold"><Money value={e.amount} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {view === 'deleted' ? (
                          <Button size="sm" variant="outline" leftIcon={<RotateCcw className="w-4 h-4" />} disabled={e.locked} onClick={() => restore.mutate(e.id, { onSuccess: () => toast.success(t('Entry restored')), onError: onErr('Could not restore') })}>{t('Restore')}</Button>
                        ) : (
                          <>
                            {isAdmin && e.status === 'PENDING' && (
                              <>
                                <Button size="icon-sm" variant="ghost" aria-label={t('Approve')} title={t('Approve')} onClick={() => approve.mutate(e.id, { onSuccess: () => toast.success(t('Entry approved')), onError: onErr('Could not approve') })}><Check className="w-4 h-4" /></Button>
                                <Button size="icon-sm" variant="ghost" aria-label={t('Reject')} title={t('Reject')} onClick={() => { const reason = window.prompt(t('Why is it rejected?')); if (reason?.trim()) reject.mutate({ id: e.id, reason: reason.trim() }, { onSuccess: () => toast.success(t('Entry rejected')), onError: onErr('Could not reject') }); }}><X className="w-4 h-4" /></Button>
                              </>
                            )}
                            <Button size="icon-sm" variant="ghost" aria-label={t('Edit')} title={t('Edit')} disabled={e.locked} onClick={() => setEditing(e)}><Pencil className="w-4 h-4" /></Button>
                            <Button size="icon-sm" variant="ghost" aria-label={t('Delete')} title={t('Delete')} disabled={e.locked}
                              onClick={() => window.confirm(t('Delete this entry? You can restore it from “Deleted”.')) && del.mutate(e.id, { onSuccess: () => toast.success(t('Entry deleted')), onError: onErr('Could not delete') })}><Trash2 className="w-4 h-4" /></Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-slate-600 dark:text-slate-300">{t('{n} entries', { n: q.data!.total })} · {t('Total')}: <Money value={q.data!.sum} className="font-semibold tabular-nums" /></span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t('Previous')}</Button>
              <Button size="sm" variant="secondary" disabled={page * 25 >= q.data!.total} onClick={() => setPage((p) => p + 1)}>{t('Next')}</Button>
            </div>
          </div>
        </>
      )}
      <EntryModal kind={kind} entry={editing} isOpen={adding || !!editing} onClose={() => { setAdding(false); setEditing(null); }} />
    </div>
  );
};

export default EntriesTab;
