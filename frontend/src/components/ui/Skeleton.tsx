import React from 'react';
import { cn } from '../../lib/cn';
import { useT } from '../../i18n';

/**
 * Loading placeholders. One family for the whole app:
 *  - Skeleton          a single block
 *  - SkeletonText      a paragraph
 *  - SkeletonStatGrid  KPI tiles
 *  - SkeletonRows      a list / table card (Track L)
 *  - SkeletonRecord    a record page: header card + tab bar + body (Track L)
 * The pulse respects prefers-reduced-motion.
 */
export const Skeleton: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className, style }) => (
  <div aria-hidden className={cn('rounded-md bg-slate-200/80 dark:bg-white/7 motion-safe:animate-pulse', className)} style={style} />
);

export const SkeletonText: React.FC<{ lines?: number; className?: string }> = ({ lines = 3, className }) => (
  <div className={cn('space-y-2', className)} aria-hidden>
    {Array.from({ length: lines }).map((_, i) => (
      <Skeleton key={i} className="h-3.5" style={{ width: i === lines - 1 ? '60%' : '100%' }} />
    ))}
  </div>
);

export const SkeletonStatGrid: React.FC<{ count?: number }> = ({ count = 4 }) => {
  const t = useT();
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" role="status" aria-label={t('Loading')}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="glass-card p-4 sm:p-5 space-y-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-20" />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
};

const ROW_WIDTHS = ['72%', '58%', '84%', '66%', '76%'];

/** A card of placeholder rows, for record-page tabs and simple lists. */
export const SkeletonRows: React.FC<{ rows?: number; className?: string; bare?: boolean }> = ({ rows = 5, className, bare }) => {
  const t = useT();
  return (
    <div role="status" aria-label={t('Loading')} className={cn(!bare && 'glass-card', 'divide-y divide-slate-100 dark:divide-white/5', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="h-4 flex-1" style={{ maxWidth: ROW_WIDTHS[i % ROW_WIDTHS.length] }} />
          <Skeleton className="h-4 w-16 shrink-0" />
        </div>
      ))}
    </div>
  );
};

/** Record page (student profile, staff record): header card, tab bar, body. */
export const SkeletonRecord: React.FC<{ withSide?: boolean }> = ({ withSide }) => {
  const t = useT();
  return (
    <div className="space-y-6" role="status" aria-label={t('Loading')}>
      <div className="space-y-2">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-7 w-56 max-w-full" />
      </div>
      <div className="glass-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <Skeleton className="w-14 h-14 rounded-full shrink-0" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-5 w-48 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-4 w-40 max-w-full" />
        </div>
      </div>
      <div className={cn('grid grid-cols-1 gap-6', withSide && 'lg:grid-cols-[minmax(0,1fr)_320px]')}>
        <div className="space-y-4 min-w-0">
          <div className="flex gap-5 border-b border-slate-200 dark:border-white/8 pb-3 overflow-hidden">
            {[16, 20, 18, 14, 20].map((w, i) => (
              <Skeleton key={i} className="h-4 shrink-0" style={{ width: `${w * 4}px` }} />
            ))}
          </div>
          <div className="glass-card p-5 sm:p-6">
            <SkeletonText lines={5} />
          </div>
        </div>
        {withSide && (
          <div className="glass-card p-5 space-y-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        )}
      </div>
    </div>
  );
};
