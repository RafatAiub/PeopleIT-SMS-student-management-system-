import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Home, Inbox, Phone, Users } from 'lucide-react';
import { Card, ErrorState, Skeleton } from '@/components/ui';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDate, useT } from '@/i18n';
import { useStudentAssociations } from '../../staff/record/staffRecord.api';

// =============================================================================
// Track E — student record "Associations" side panel: family, siblings,
// guardians, class teacher and the admissions enquiry the student came from.
// The server leaves out (null) whatever this viewer may not see; a null part
// is not shown at all, an empty one says "none".
// =============================================================================

const Block: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <section className="py-3 first:pt-0 last:pb-0">
    <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
      <span aria-hidden>{icon}</span>
      {title}
    </h4>
    {children}
  </section>
);

const Muted: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-sm text-slate-500 dark:text-slate-400">{children}</p>;

const linkCls = 'font-medium text-primary-700 dark:text-primary-300 hover:underline wrap-break-word';

export const AssociationsPanel: React.FC<{ studentId: string }> = ({ studentId }) => {
  const t = useT();
  const { data, isLoading, isError, refetch } = useStudentAssociations(studentId);

  return (
    <Card className="p-5">
      <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-3">{t('Associations')}</h3>
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : isError || !data ? (
        <ErrorState compact className="py-4!" title={t('Could not load associations.')} onRetry={() => refetch()} />
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-white/5">
          <Block icon={<GraduationCap className="w-3.5 h-3.5" />} title={t('Class teacher')}>
            {data.classTeacher ? (
              <div className="text-sm">
                <Link to={`/staff/${data.classTeacher.userId}`} className={linkCls}>{data.classTeacher.name}</Link>
                {data.section && <span className="text-slate-500 dark:text-slate-400"> · {data.section.className} - {data.section.name}</span>}
              </div>
            ) : (
              <Muted>{data.section ? t('No class teacher assigned') : t('Not in a section yet')}</Muted>
            )}
          </Block>

          {data.family !== null || data.siblings !== null ? (
            <Block icon={<Home className="w-3.5 h-3.5" />} title={t('Family')}>
              {data.family ? <Link to={`/families/${data.family.id}`} className={`text-sm ${linkCls}`}>{data.family.name}</Link> : <Muted>{t('No family yet')}</Muted>}
              {data.siblings && data.siblings.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {data.siblings.map((s) => (
                    <li key={s.id} className="text-sm">
                      <Link to={`/students/${s.id}`} className={linkCls}>{s.name}</Link>
                      <span className="text-slate-500 dark:text-slate-400">
                        {' · '}{t('Sibling')}{s.className ? ` · ${s.className}${s.sectionName ? ` - ${s.sectionName}` : ''}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {data.family && data.siblings && data.siblings.length === 0 && <Muted>{t('No siblings in this school')}</Muted>}
            </Block>
          ) : null}

          {data.guardians && (
            <Block icon={<Users className="w-3.5 h-3.5" />} title={t('Guardians')}>
              {data.guardians.length === 0 ? (
                <Muted>{t('No guardian linked')}</Muted>
              ) : (
                <ul className="space-y-2">
                  {data.guardians.map((g) => (
                    <li key={g.id} className="text-sm">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {g.name}
                        {g.isPrimary && <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">({t('Primary')})</span>}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                        {g.relationship && <span>{t(g.relationship.charAt(0) + g.relationship.slice(1).toLowerCase())}</span>}
                        {g.phone && (
                          <a href={`tel:${g.phone}`} className="inline-flex items-center gap-1 hover:underline min-h-[44px] sm:min-h-0">
                            <Phone className="w-3.5 h-3.5" aria-hidden /> {g.phone}
                          </a>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Block>
          )}

          {data.canSeeEnquiry && (
            <Block icon={<Inbox className="w-3.5 h-3.5" />} title={t('Admissions enquiry')}>
              {data.enquiry ? (
                <div className="text-sm flex flex-wrap items-center gap-2">
                  <Link to={`/admissions/enquiries?enquiry=${data.enquiry.id}`} className={linkCls}>{data.enquiry.studentName}</Link>
                  <StatusBadge status={data.enquiry.status} />
                  <span className="text-slate-500 dark:text-slate-400">{formatDate(data.enquiry.createdAt)}</span>
                </div>
              ) : (
                <Muted>{t('Not converted from an enquiry')}</Muted>
              )}
            </Block>
          )}
        </div>
      )}
    </Card>
  );
};

export default AssociationsPanel;
