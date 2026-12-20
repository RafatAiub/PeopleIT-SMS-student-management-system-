import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Select, SkeletonRows, Table, TableCell, TableHead, TableHeaderCell, TableRow } from '@/components/ui';
import { useT } from '@/i18n';
import { useModuleState } from '@/hooks/useModules';
import { type ClassOption, type Exam, type SectionOption, classLabel, examsApi, fetchClasses, fetchSections } from '@/api/exams.api';
import { MODULE_KEY, admitCardPdf, apiError, useCandidates, type CardLang } from './admitCards.api';

/** "classId|sectionId" — sectionId is empty for "all sections". */
interface ClassSectionOption {
  value: string;
  classId: string;
  sectionId?: string;
  label: string;
}

/** Exam > Admit cards — pick an exam and a class/section, then print 2 or 4 cards per A4 page. */
const AdmitCards: React.FC = () => {
  const t = useT();
  const navigate = useNavigate();
  const mod = useModuleState(MODULE_KEY);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [sections, setSections] = useState<SectionOption[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState('');
  const [classValue, setClassValue] = useState('');
  const [perPage, setPerPage] = useState<2 | 4>(2);
  const [lang, setLang] = useState<CardLang>('both');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [printing, setPrinting] = useState<'all' | 'chosen' | null>(null);

  useEffect(() => {
    Promise.all([fetchClasses(), fetchSections()]).then(([c, s]) => {
      setClasses(c);
      setSections(s);
    });
    examsApi.list().then(setExams).catch(() => toast.error(t('Could not load exams')));
  }, [t]);

  const exam = exams.find((x) => x.id === examId);
  const classOptions = useMemo<ClassSectionOption[]>(() => {
    const byClass = new Map<string, SectionOption[]>();
    for (const s of sections) byClass.set(s.class.id, [...(byClass.get(s.class.id) ?? []), s]);
    const usable = exam && exam.classes.length ? classes.filter((c) => exam.classes.some((x) => x.class.id === c.id)) : classes;
    return usable.flatMap((c) => {
      const secs = byClass.get(c.id) ?? [];
      const all = { value: `${c.id}|`, classId: c.id, label: secs.length ? `${classLabel(c)} - ${t('All sections')}` : classLabel(c) };
      return [all, ...secs.map((s) => ({ value: `${c.id}|${s.id}`, classId: c.id, sectionId: s.id, label: `${c.name} - ${s.name}` }))];
    });
  }, [classes, sections, exam, t]);

  const chosen = classOptions.find((o) => o.value === classValue);
  useEffect(() => {
    if (classValue && !chosen) setClassValue('');
  }, [classValue, chosen]);
  useEffect(() => setSelected(new Set()), [examId, classValue]);

  const q = useCandidates(examId, chosen?.classId, chosen?.sectionId);
  const rows = q.data ?? [];
  const blocked = rows.filter((r) => r.blocked);
  const printable = rows.filter((r) => !r.blocked);

  const print = async (mode: 'all' | 'chosen') => {
    if (!examId || !chosen) return;
    setPrinting(mode);
    try {
      const { skipped } = await admitCardPdf(examId, {
        classId: chosen.classId,
        sectionId: chosen.sectionId,
        studentIds: mode === 'chosen' ? [...selected] : undefined,
        perPage,
        lang,
      });
      if (skipped > 0) toast(t('{n} students were left out because of unpaid fees.', { n: skipped }));
    } catch (err) {
      toast.error(await apiError(err, t('Could not make the admit cards')));
    } finally {
      setPrinting(null);
    }
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allChosen = printable.length > 0 && printable.every((r) => selected.has(r.id));

  if (!mod.isLoading && !mod.enabled) {
    return (
      <div>
        <PageHeader title={t('Admit cards')} />
        <Alert tone="info">{t('Admit cards and seat plans are switched off. Turn them on in Settings → Modules.')}</Alert>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('Admit cards')}
        description={t('Print admit cards with the exam routine, 2 or 4 to an A4 page.')}
        actions={
          <Button variant="secondary" size="sm" onClick={() => navigate('/exams/seat-plan')}>
            {t('Seat plan')}
          </Button>
        }
      />

      <Card className="mb-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select label={t('Exam')} value={examId} onChange={(e) => setExamId(e.target.value)} placeholder={t('Select exam')} options={exams.map((x) => ({ value: x.id, label: x.name }))} />
          <Select label={t('Class and section')} value={classValue} onChange={(e) => setClassValue(e.target.value)} placeholder={t('Select class')} options={classOptions.map((o) => ({ value: o.value, label: o.label }))} disabled={!examId} />
          <Select
            label={t('Cards per page')}
            value={String(perPage)}
            onChange={(e) => setPerPage(e.target.value === '4' ? 4 : 2)}
            options={[
              { value: '2', label: t('2 per page (large)') },
              { value: '4', label: t('4 per page (compact)') },
            ]}
          />
          <Select
            label={t('Card language')}
            value={lang}
            onChange={(e) => setLang(e.target.value as CardLang)}
            options={[
              { value: 'both', label: t('English and Bangla') },
              { value: 'en', label: t('English only') },
              { value: 'bn', label: t('Bangla only') },
            ]}
          />
        </div>
      </Card>

      {blocked.length > 0 && (
        <Alert tone="warning" className="mb-4" title={t('{n} students have their admit card blocked for unpaid fees', { n: blocked.length })}>
          {t('They will be left out of the print. To print them, clear the dues or unblock or exempt them in Fees → Dues → Restricted.')}{' '}
          <Link className="underline font-medium" to="/fees/dues?tab=restricted">{t('Open restricted students')}</Link>
        </Alert>
      )}

      {!examId || !chosen ? (
        <Card>
          <EmptyState title={t('Choose an exam and a class')} description={t('The students of that class appear here, ready to print.')} />
        </Card>
      ) : q.isLoading ? (
        <SkeletonRows rows={6} />
      ) : q.isError ? (
        <Alert tone="danger">{t('Could not load the students')}</Alert>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title={t('No students found')} description={t('This class has no active students for the exam.')} />
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('{n} students', { n: rows.length })}
              {selected.size > 0 && ` · ${t('{n} chosen', { n: selected.size })}`}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={selected.size === 0 || !!printing} isLoading={printing === 'chosen'} onClick={() => print('chosen')}>
                {t('Print chosen')}
              </Button>
              <Button variant="brand" leftIcon={<Printer className="w-4 h-4" />} disabled={printable.length === 0 || !!printing} isLoading={printing === 'all'} onClick={() => print('all')}>
                {t('Print admit cards')}
              </Button>
            </div>
          </div>
          <Table>
            <TableHead>
              <TableHeaderCell className="w-10">
                <input
                  type="checkbox"
                  aria-label={t('Choose all')}
                  checked={allChosen}
                  onChange={() => setSelected(allChosen ? new Set() : new Set(printable.map((r) => r.id)))}
                />
              </TableHeaderCell>
              <TableHeaderCell>{t('Roll')}</TableHeaderCell>
              <TableHeaderCell>{t('Student')}</TableHeaderCell>
              <TableHeaderCell>{t('Class')}</TableHeaderCell>
              <TableHeaderCell>{t('Seat')}</TableHeaderCell>
              <TableHeaderCell>{t('Status')}</TableHeaderCell>
            </TableHead>
            <tbody>
              {rows.map((r) => (
                <TableRow key={r.id} selected={selected.has(r.id)}>
                  <TableCell>
                    <input type="checkbox" aria-label={r.name} disabled={r.blocked} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                  </TableCell>
                  <TableCell className="tabular-nums">{r.roll ?? '—'}</TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-900 dark:text-white">{r.name}</p>
                    <p className="text-xs text-slate-500">{r.studentCode}{!r.hasPhoto && ` · ${t('No photo')}`}</p>
                  </TableCell>
                  <TableCell>{[r.className, r.sectionName].filter(Boolean).join(' - ')}</TableCell>
                  <TableCell className="text-sm">{r.seat ?? <span className="text-slate-400">{t('Not seated')}</span>}</TableCell>
                  <TableCell>
                    {r.blocked ? (
                      <Badge variant="danger" title={r.blockedReason ?? undefined}>
                        {t('Blocked')}: {r.blockedReason}
                      </Badge>
                    ) : (
                      <Badge variant="neutral">{t('Ready')}</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </div>
  );
};

export default AdmitCards;
