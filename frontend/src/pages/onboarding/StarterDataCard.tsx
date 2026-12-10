import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import apiClient from '@/api/client';
import { Button, Card, Checkbox, Input } from '@/components/ui';
import { useT } from '@/i18n';
import { ONBOARDING_KEY, apiErrorMessage } from '@/components/saas/saas.api';

// =============================================================================
// B044 — opt-in starter data. Nothing is created until the admin presses the
// button; reading pages never creates classes, sections, sessions or exams.
// =============================================================================

const DEFAULT_CLASSES = 'KG, Nursery, Class 1, Class 2, Class 3, Class 4, Class 5, Class 6, Class 7, Class 8, Class 9, Class 10';

const split = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

export const StarterDataCard: React.FC = () => {
  const t = useT();
  const qc = useQueryClient();
  const year = new Date().getFullYear();
  const [classes, setClasses] = useState(DEFAULT_CLASSES);
  const [sections, setSections] = useState('A, B');
  const [withSession, setWithSession] = useState(true);
  const [session, setSession] = useState({ label: String(year), startDate: `${year}-01-01`, endDate: `${year}-12-31` });
  const [withExams, setWithExams] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.post('/saas/onboarding/starter-data', {
        classes: split(classes),
        sections: split(sections),
        ...(withSession ? { sessionYear: session } : {}),
        standardExams: withExams,
      });
      const r = data.data as { classes: number; sections: number; exams: number };
      toast.success(t('Created {c} classes and {s} sections.', { c: r.classes, s: r.sections }));
      qc.invalidateQueries({ queryKey: ONBOARDING_KEY });
    } catch (err) {
      toast.error(apiErrorMessage(err, t('Could not create the starter data.')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4">
      <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('Quick start: create starter classes')}</h3>
      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
        {t('Optional. Edit the lists, then press Create. Nothing is added until you do.')}
      </p>
      <div className="grid gap-3 mt-4">
        <Input label={t('Classes (comma separated)')} value={classes} onChange={(e) => setClasses(e.target.value)} />
        <Input label={t('Sections for each class (comma separated)')} value={sections} onChange={(e) => setSections(e.target.value)} />
        <Checkbox label={t('Also create a session year')} checked={withSession} onChange={(e) => setWithSession(e.target.checked)} />
        {withSession && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label={t('Session name')} value={session.label} onChange={(e) => setSession((s) => ({ ...s, label: e.target.value }))} />
            <Input label={t('Starts')} type="date" value={session.startDate} onChange={(e) => setSession((s) => ({ ...s, startDate: e.target.value }))} />
            <Input label={t('Ends')} type="date" value={session.endDate} onChange={(e) => setSession((s) => ({ ...s, endDate: e.target.value }))} />
          </div>
        )}
        <Checkbox label={t('Also create Mid Term, Half Yearly and Final Term exams')} checked={withExams} onChange={(e) => setWithExams(e.target.checked)} />
      </div>
      <div className="mt-4">
        <Button onClick={submit} isLoading={busy} disabled={split(classes).length === 0}>
          {t('Create')}
        </Button>
      </div>
    </Card>
  );
};

export default StarterDataCard;
