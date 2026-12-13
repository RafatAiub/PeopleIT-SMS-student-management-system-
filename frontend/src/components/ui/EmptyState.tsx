import React from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useT } from '../../i18n';

/**
 * EmptyState — the one "nothing here yet" pattern: icon + title + one-line
 * message + optional action. Pair with <ErrorState> (failed load, Retry) and
 * the Skeleton family (loading) so every list and record tab reads the same.
 *
 * Callers pass already-translated `title` / `description`; the defaults are
 * translated here.
 */
export interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, description, icon, action, compact = false, className }) => {
  const t = useT();
  const body = description === undefined ? t('There are no items to display.') : description;
  return (
    <div
      role="status"
      className={cn('flex flex-col items-center justify-center px-4 text-center animate-fadeIn', compact ? 'py-8' : 'py-14', className)}
    >
      <div
        aria-hidden
        className={cn(
          'rounded-xl bg-slate-100 dark:bg-white/6 flex items-center justify-center text-slate-500 dark:text-slate-400',
          compact ? 'w-10 h-10 mb-3 [&>svg]:w-5 [&>svg]:h-5' : 'w-12 h-12 mb-4 [&>svg]:w-6 [&>svg]:h-6'
        )}
      >
        {icon || <Inbox />}
      </div>
      <h3 className={cn('font-semibold text-slate-900 dark:text-slate-50', compact ? 'text-sm' : 'text-base')}>{title ?? t('No data found')}</h3>
      {body && <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mt-1 leading-relaxed">{body}</p>}
      {action && <div className={compact ? 'mt-4' : 'mt-5'}>{action}</div>}
    </div>
  );
};

export default EmptyState;
