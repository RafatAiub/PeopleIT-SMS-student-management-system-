import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, XCircle, ShieldQuestion } from 'lucide-react';
import apiClient from '../../api/client';
import { LogoMark } from '../../components/common/LogoMark';
import { LanguageSwitcher } from '../../components/auth/AuthShell';
import { formatDate, useT } from '@/i18n';

type Status = 'VALID' | 'EXAM_DELETED' | 'STUDENT_INACTIVE';

interface AdmitVerifyInfo {
  status: Status;
  institution: { name: string; logoUrl: string | null };
  student: { name: string; photoUrl: string | null; className: string | null; sectionName: string | null; roll: string | null };
  exam: { name: string; startDate: string; endDate: string } | null;
}

// Public, unauthenticated page reached by scanning the QR on a printed admit
// card (FRONTEND_URL/verify/admit/<token>). Same layout as the ID card verify
// page; the API (admitCard.public.routes.ts) needs no login and returns only
// the school, the student's name/photo/class/roll, the exam and a status.
export default function VerifyAdmitCard() {
  const t = useT();
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<AdmitVerifyInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!token) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    let cancelled = false;
    apiClient
      .get(`/admit-cards/verify/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!cancelled) setInfo(res.data.data);
      })
      .catch(() => {
        // A bad link and a server hiccup look the same from outside.
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const isValid = info?.status === 'VALID';
  const reason =
    info?.status === 'EXAM_DELETED'
      ? t('This exam has been removed by the school.')
      : info?.status === 'STUDENT_INACTIVE'
        ? t('This student is no longer active at the school.')
        : null;
  const classLine = info ? [info.student.className, info.student.sectionName].filter(Boolean).join(' - ') : '';
  const examDates = info?.exam
    ? formatDate(info.exam.startDate) === formatDate(info.exam.endDate)
      ? formatDate(info.exam.startDate)
      : `${formatDate(info.exam.startDate)} – ${formatDate(info.exam.endDate)}`
    : '';

  return (
    <div className="relative min-h-screen bg-slate-100 dark:bg-surface-950 flex items-center justify-center p-4">
      <LanguageSwitcher />

      <div className="w-full max-w-sm">
        {loading ? (
          <div className="flex flex-col items-center gap-4 py-16" role="status">
            <div className="animate-spin rounded-full h-10 w-10 border-2 border-slate-300 border-t-[#0a0a0a] dark:border-white/20 dark:border-t-white" />
            <p className="text-slate-500 dark:text-slate-400 text-sm">{t('Checking admit card...')}</p>
          </div>
        ) : notFound || !info ? (
          <div className="bg-white dark:bg-surface-900 rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-white/5 flex items-center justify-center mx-auto">
                <ShieldQuestion className="w-8 h-8 text-slate-400" />
              </div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-white">{t('This admit card could not be verified')}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t('The QR code may be damaged, copied or changed. Ask the student to see the exam office.')}
              </p>
            </div>
            <div className="px-6 py-4 flex items-center justify-center gap-2 font-semibold text-sm bg-[#dc2626] text-white">
              <XCircle className="w-5 h-5" aria-hidden="true" />
              {t('Not valid')}
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-surface-900 rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="p-6 text-center border-b border-slate-100 dark:border-white/5">
              {info.institution.logoUrl ? (
                <img src={info.institution.logoUrl} alt={info.institution.name} className="w-12 h-12 rounded-lg object-contain mx-auto mb-3 bg-white border border-slate-200" />
              ) : (
                <LogoMark className="w-12 h-12 mx-auto mb-3" />
              )}
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{info.institution.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('Admit card')}</p>
            </div>

            <div className="p-6 flex flex-col items-center gap-3">
              <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-slate-100 dark:border-white/10 bg-slate-100 flex-shrink-0">
                {info.student.photoUrl ? (
                  <img src={info.student.photoUrl} alt={info.student.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">{t('No photo')}</div>
                )}
              </div>
              <div className="text-center">
                <h1 className="text-lg font-semibold text-slate-900 dark:text-white">{info.student.name}</h1>
                {classLine && <p className="text-sm text-slate-500 dark:text-slate-400">{classLine}</p>}
              </div>
              <dl className="w-full grid grid-cols-2 gap-3 border-t border-slate-100 dark:border-white/5 pt-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Roll')}</dt>
                  <dd className="font-medium tabular-nums text-slate-900 dark:text-white">{info.student.roll || '-'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Exam')}</dt>
                  <dd className="font-medium text-slate-900 dark:text-white">{info.exam?.name ?? '-'}</dd>
                </div>
                {examDates && (
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">{t('Exam dates')}</dt>
                    <dd className="font-medium tabular-nums text-slate-900 dark:text-white">{examDates}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div
              className={`px-6 py-4 flex items-center justify-center gap-2 font-semibold text-sm text-white ${isValid ? 'bg-emerald-700' : 'bg-[#dc2626]'}`}
              role="status"
            >
              {isValid ? <CheckCircle2 className="w-5 h-5" aria-hidden="true" /> : <XCircle className="w-5 h-5" aria-hidden="true" />}
              {isValid ? t('Valid admit card') : t('Not valid')}
            </div>
            {reason && <p className="px-6 py-3 text-center text-xs text-slate-600 dark:text-slate-300">{reason}</p>}
            {isValid && (
              <p className="px-6 py-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                {t('Check that the photo matches the student in front of you.')}
              </p>
            )}
          </div>
        )}

        <p className="text-center mt-6">
          <Link to="/login" className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
            {t('Go to PeopleNIT SMS login')}
          </Link>
        </p>
      </div>
    </div>
  );
}
