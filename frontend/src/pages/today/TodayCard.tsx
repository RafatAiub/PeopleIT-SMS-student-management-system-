import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import { Card, Skeleton } from '@/components/ui';
import { useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { LEVEL_STYLE, type Level } from './today.logic';

// =============================================================================
// Shared building blocks for the principal "Today" cards: a card shell with
// skeleton / quiet-error / all-clear states, a big-number metric and an action link.
// =============================================================================

interface ShellProps {
  icon: React.ReactNode;
  title: string;
  level: Level;
  loading?: boolean;
  /** Every query behind the card failed. */
  error?: boolean;
  onRetry?: () => void;
  /** Nothing needs doing: show `clearText` instead of the body. */
  clear?: boolean;
  clearText?: string;
  /** Action links shown at the bottom (already permission-filtered). */
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

export const TodayCard: React.FC<ShellProps> = ({ icon, title, level, loading, error, onRetry, clear, clearText, actions, children }) => {
  const t = useT();
  const style = LEVEL_STYLE[level];
  return (
    <Card className="flex flex-col gap-4 h-full" aria-busy={loading || undefined}>
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 [&>svg]:w-4.5 [&>svg]:h-4.5">{icon}</span>
        <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50 flex-1 min-w-0 wrap-break-word">{title}</h2>
        {!loading && !error && (
          <span className={cn('inline-block w-2.5 h-2.5 rounded-full shrink-0', style.dot)} role="img" aria-label={t(level === 'clear' ? 'All clear' : level === 'critical' ? 'Needs attention now' : level === 'warning' ? 'Needs attention' : 'For your information')} />
        )}
      </div>

      {loading ? (
        <div className="space-y-2" aria-hidden>
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : error ? (
        <div role="alert" className="text-sm text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-300 shrink-0" aria-hidden />
          <span>{t('Could not load this right now.')}</span>
          {onRetry && (
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 font-medium text-primary-700 dark:text-primary-300 hover:underline min-h-8 pointer-coarse:min-h-11">
              <RefreshCw className="w-3.5 h-3.5" aria-hidden />{t('Retry')}
            </button>
          )}
        </div>
      ) : clear ? (
        <p className="flex items-center gap-2 text-sm text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4.5 h-4.5 shrink-0" aria-hidden />{clearText ?? t('All clear')}
        </p>
      ) : (
        <div className="space-y-3 flex-1">{children}</div>
      )}

      {actions && !loading && <div className="flex flex-wrap gap-2 mt-auto pt-1">{actions}</div>}
    </Card>
  );
};

/** One big number with a one-line sentence under it. */
export const Metric: React.FC<{ value: React.ReactNode; sentence: React.ReactNode; level?: Level; muted?: boolean }> = ({ value, sentence, level = 'info', muted }) => (
  <div className="min-w-0">
    <p className={cn('text-2xl font-semibold tracking-tight tabular-nums leading-8', muted ? 'text-slate-500 dark:text-slate-400' : LEVEL_STYLE[level].number)}>{value}</p>
    <p className="text-sm text-slate-600 dark:text-slate-300">{sentence}</p>
  </div>
);

/** A thin skeleton for a metric whose own query is still loading while the card is not. */
export const MetricSkeleton: React.FC = () => (
  <div className="space-y-1.5" aria-hidden><Skeleton className="h-7 w-24" /><Skeleton className="h-4 w-40" /></div>
);

/** Deep-link button. `primary` uses the brand fill (#c2550a via primary-600) with white text. */
export const ActionLink: React.FC<{ to: string; children: React.ReactNode; primary?: boolean }> = ({ to, children, primary }) => (
  <Link
    to={to}
    className={cn(
      'inline-flex items-center gap-1.5 rounded-lg min-h-10 pointer-coarse:min-h-11 px-3.5 text-sm font-medium transition-colors',
      primary
        ? 'bg-primary-600 hover:bg-primary-700 text-white shadow-xs'
        : 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 dark:bg-white/6 dark:hover:bg-white/10 dark:text-slate-100 dark:border-white/12',
    )}
  >
    {children}<ArrowRight className="w-3.5 h-3.5" aria-hidden />
  </Link>
);
