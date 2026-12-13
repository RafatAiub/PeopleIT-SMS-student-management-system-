import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import apiClient from '../../api/client';
import { formatDate, useLocale, useT } from '../../i18n';

interface RoutineEntry {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  totalMarks: string | number;
  exam: { id: string; name: string };
  subject: { id: string; name: string };
}

interface StudentRoutine {
  studentId: string;
  name: string;
  className: string | null;
  entries: RoutineEntry[];
}

/** B007: read-only exam routine for a student, or each of a guardian's children. */
export default function MyExamRoutine() {
  const t = useT();
  useLocale();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['exam-timetable-mine'],
    queryFn: async () => (await apiClient.get('/exams/timetable/mine')).data.data as StudentRoutine[],
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('Exam routine')}</h1>
        <p className="text-sm text-gray-500">{t('Dates and times of upcoming exams for your class.')}</p>
      </div>

      {isLoading && <p className="text-sm text-gray-500">{t('Loading...')}</p>}
      {isError && <p className="text-sm text-red-600">{t('Could not load the exam routine.')}</p>}
      {data && data.length === 0 && <p className="text-sm text-gray-500">{t('No student is linked to this account.')}</p>}

      {data?.map((s) => {
        // Group by exam so each exam reads as one routine.
        const byExam = new Map<string, { name: string; rows: RoutineEntry[] }>();
        for (const e of s.entries) {
          const g = byExam.get(e.exam.id) ?? { name: e.exam.name, rows: [] };
          g.rows.push(e);
          byExam.set(e.exam.id, g);
        }
        return (
          <section key={s.studentId} className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="font-semibold text-gray-900">
              {s.name}
              {s.className && <span className="ml-2 text-sm font-normal text-gray-500">{s.className}</span>}
            </h2>
            {byExam.size === 0 && (
              <p className="mt-3 flex items-center gap-2 text-sm text-gray-500">
                <CalendarDays className="h-4 w-4" /> {t('No exam routine has been published for this class yet.')}
              </p>
            )}
            {[...byExam.entries()].map(([examId, g]) => (
              <div key={examId} className="mt-4">
                <h3 className="text-sm font-semibold text-gray-700">{g.name}</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-500">
                        <th className="py-2 pr-4 font-medium">{t('Date')}</th>
                        <th className="py-2 pr-4 font-medium">{t('Time')}</th>
                        <th className="py-2 pr-4 font-medium">{t('Subject')}</th>
                        <th className="py-2 font-medium">{t('Total marks')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r) => (
                        <tr key={r.id} className="border-t border-gray-100">
                          <td className="py-2 pr-4">{formatDate(r.date.slice(0, 10) + 'T00:00:00Z')}</td>
                          <td className="py-2 pr-4">{r.startTime}–{r.endTime}</td>
                          <td className="py-2 pr-4">{r.subject.name}</td>
                          <td className="py-2">{Number(r.totalMarks)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
