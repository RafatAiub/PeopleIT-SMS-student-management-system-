import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, Coins, Cpu, Gauge, Settings2 } from 'lucide-react';
import { Badge, Button, Card, CardHeader, ErrorState, PageHeader, Select, SkeletonStatGrid, StatCard, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '../../components/ui';
import { useT } from '../../i18n';
import { errorMessage } from './aiUtils';
import { TASK_LABEL, useAiUsage, type AiTask, type UsageGroup } from './aiConfig.api';

// Track H: AI calls, tokens and estimated cost by task, model and month.
// School admins see their school; a super admin without a school selected
// sees the whole platform plus the schools that use AI most.

const usd = (n: number) => (n === 0 ? '$0' : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
const num = (n: number) => n.toLocaleString();

function GroupTable({ rows, keyLabel, renderKey }: { rows: UsageGroup[]; keyLabel: string; renderKey?: (k: string) => React.ReactNode }) {
  const t = useT();
  if (!rows.length) return <p className="text-sm text-slate-500 dark:text-slate-400">{t('No AI calls in this period.')}</p>;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHead>
            <TableHeaderCell>{keyLabel}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('Requests')}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('Failed')}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('Input tokens')}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('Output tokens')}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('Avg. time')}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('Est. cost')}</TableHeaderCell>
            <TableHeaderCell>{t('Bangla check')}</TableHeaderCell>
          </TableHead>
        <tbody>
          {rows.map((r) => (
            <TableRow key={r.key}>
              <TableCell className="font-medium">{renderKey ? renderKey(r.key) : r.key}</TableCell>
              <TableCell className="text-right tabular-nums">{num(r.requests)}</TableCell>
              <TableCell className="text-right tabular-nums">{num(r.failed)}</TableCell>
              <TableCell className="text-right tabular-nums">{num(r.inputTokens)}</TableCell>
              <TableCell className="text-right tabular-nums">{num(r.outputTokens)}</TableCell>
              <TableCell className="text-right tabular-nums">{r.avgLatencyMs ? `${(r.avgLatencyMs / 1000).toFixed(1)} s` : '—'}</TableCell>
              <TableCell className="text-right tabular-nums">{usd(r.costUsd)}</TableCell>
              <TableCell>
                {r.bnLow > 0 && <Badge variant="warning">{t('{n} weak', { n: r.bnLow })}</Badge>}{' '}
                {r.bnRetried > 0 && <Badge variant="info">{t('{n} retried', { n: r.bnRetried })}</Badge>}
                {r.bnLow === 0 && r.bnRetried === 0 && '—'}
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export default function AiUsagePage() {
  const t = useT();
  const navigate = useNavigate();
  const [months, setMonths] = useState(6);
  const query = useAiUsage(months);
  const d = query.data;
  const isPlatform = d?.scope === 'PLATFORM';

  const capText = (used: number, cap: number | null) => (cap == null ? num(used) : `${num(used)} / ${num(cap)}`);

  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex items-center gap-2"><BarChart3 className="w-6 h-6 text-primary-600 dark:text-primary-400" />{isPlatform ? t('AI usage: all schools') : t('AI usage')}</span>}
        description={t('AI calls, tokens and estimated cost. Free models cost $0. Costs are estimates from public price lists.')}
        breadcrumbs={[{ label: t('AI Assistant'), to: '/ai' }, { label: t('AI usage') }]}
        actions={
          <div className="flex items-center gap-2">
            <Select
              aria-label={t('Period')}
              value={String(months)}
              onChange={(e) => setMonths(Number(e.target.value))}
              options={[1, 3, 6, 12].map((m) => ({ value: String(m), label: m === 1 ? t('This month') : t('Last {n} months', { n: m }) }))}
            />
            <Button variant="secondary" leftIcon={<Settings2 className="w-4 h-4" />} onClick={() => navigate('/ai/settings')}>{t('AI settings')}</Button>
          </div>
        }
      />

      {query.isError ? (
        <ErrorState title={t('Could not load AI usage')} message={errorMessage(query.error, '')} onRetry={() => query.refetch()} />
      ) : !d ? (
        <SkeletonStatGrid />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t('AI requests')} value={num(d.totals.requests)} icon={<Cpu />} hint={t('{n} failed', { n: num(d.totals.failed) })} />
            <StatCard label={t('Tokens')} value={num(d.totals.inputTokens + d.totals.outputTokens)} icon={<Gauge />} hint={t('{i} in · {o} out', { i: num(d.totals.inputTokens), o: num(d.totals.outputTokens) })} />
            <StatCard label={t('Estimated cost')} value={usd(d.totals.costUsd)} icon={<Coins />} tone="success" />
            {d.thisMonth ? (
              <StatCard
                label={t('This month vs limit')}
                value={capText(d.thisMonth.requests, d.thisMonth.monthlyRequestCap)}
                icon={<BarChart3 />}
                tone={d.thisMonth.monthlyRequestCap != null && d.thisMonth.requests >= d.thisMonth.monthlyRequestCap ? 'danger' : 'primary'}
                hint={t('Tokens: {v}', { v: capText(d.thisMonth.tokens, d.thisMonth.monthlyTokenCap) })}
              />
            ) : (
              <StatCard label={t('Template answers')} value={num(d.totals.templateCount)} icon={<BarChart3 />} hint={t('Shown when AI was off, failed or not set up')} />
            )}
          </div>

          <Card>
            <CardHeader title={t('By task')} />
            <GroupTable rows={d.byTask} keyLabel={t('Task')} renderKey={(k) => (TASK_LABEL[k as AiTask] ? t(TASK_LABEL[k as AiTask].label) : k)} />
          </Card>
          <Card>
            <CardHeader title={t('By model')} description={t('“template” means the built-in text made from your data, with no AI call.')} />
            <GroupTable rows={d.byModel} keyLabel={t('Model')} />
          </Card>
          <Card>
            <CardHeader title={t('By month')} />
            <GroupTable rows={d.byMonth} keyLabel={t('Month')} />
          </Card>

          {isPlatform && (
            <Card>
              <CardHeader title={t('Schools using AI most')} />
              {d.bySchool.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('No AI calls in this period.')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHead>
                        <TableHeaderCell>{t('School')}</TableHeaderCell>
                        <TableHeaderCell className="text-right">{t('Requests')}</TableHeaderCell>
                        <TableHeaderCell className="text-right">{t('Tokens')}</TableHeaderCell>
                        <TableHeaderCell className="text-right">{t('Est. cost')}</TableHeaderCell>
                      </TableHead>
                    <tbody>
                      {d.bySchool.map((s) => (
                        <TableRow key={s.institutionId}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell className="text-right tabular-nums">{num(s.requests)}</TableCell>
                          <TableCell className="text-right tabular-nums">{num(s.tokens)}</TableCell>
                          <TableCell className="text-right tabular-nums">{usd(s.costUsd)}</TableCell>
                        </TableRow>
                      ))}
                    </tbody>
                  </Table>
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
