import React from 'react';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Skeleton } from '@/components/ui';
import { Input, Select } from '@/components/ui/Input';
import { useAuthStore } from '@/store/authStore';
import { useT } from '@/i18n';
import {
  checkBanglaName,
  checkCode,
  checkNid,
  clean,
  cleanDigits,
  enumOptions,
  stripSeparators,
} from '@/lib/bdFields';
import {
  DEGREES,
  EMPLOYMENT_TYPES,
  MPO_STATUSES,
  PAY_SCALE_GRADES,
  useEmployeeDetails,
  useSaveEmployeeDetails,
  type EmployeeDetails,
} from './employeeDetails.api';

interface Row {
  degree: string;
  institution: string;
  board: string;
  subject: string;
  passingYear: string;
  result: string;
}

interface FormState {
  nameBn: string;
  fatherNameEn: string;
  fatherNameBn: string;
  motherNameEn: string;
  motherNameBn: string;
  nidNumber: string;
  employmentType: string;
  firstJoiningDate: string;
  mpoStatus: string;
  mpoIndexNumber: string;
  mpoEnlistingDate: string;
  payScaleGrade: string;
  bankName: string;
  bankBranchName: string;
  bankRoutingNumber: string;
  bankAccountName: string;
  bankAccountNumber: string;
  education: Row[];
}

const STR_KEYS = [
  'nameBn', 'fatherNameEn', 'fatherNameBn', 'motherNameEn', 'motherNameBn', 'nidNumber', 'employmentType',
  'firstJoiningDate', 'mpoStatus', 'mpoIndexNumber', 'mpoEnlistingDate', 'payScaleGrade', 'bankName',
  'bankBranchName', 'bankRoutingNumber', 'bankAccountName', 'bankAccountNumber',
] as const;

const emptyRow = (): Row => ({ degree: 'SSC', institution: '', board: '', subject: '', passingYear: '', result: '' });

function toForm(d: EmployeeDetails): FormState {
  const f = { education: [] as Row[] } as FormState;
  for (const k of STR_KEYS) (f as any)[k] = (d as any)[k] ?? '';
  // API dates are ISO timestamps; <input type="date"> needs YYYY-MM-DD.
  f.firstJoiningDate = f.firstJoiningDate ? f.firstJoiningDate.slice(0, 10) : '';
  f.mpoEnlistingDate = f.mpoEnlistingDate ? f.mpoEnlistingDate.slice(0, 10) : '';
  f.education = (d.educationHistory ?? []).map((r) => ({
    degree: r.degree,
    institution: r.institution ?? '',
    board: r.board ?? '',
    subject: r.subject ?? '',
    passingYear: r.passingYear != null ? String(r.passingYear) : '',
    result: r.result ?? '',
  }));
  return f;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ROUTING_RE = /^\d{9}$/;
const ACCOUNT_RE = /^[\d-]{6,24}$/;

function validate(f: FormState, nidHidden: boolean, bankHidden: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  const put = (k: string, m: string) => { if (m) e[k] = m; };
  put('nameBn', checkBanglaName(f.nameBn));
  put('fatherNameBn', checkBanglaName(f.fatherNameBn));
  put('motherNameBn', checkBanglaName(f.motherNameBn));
  if (!nidHidden) put('nidNumber', checkNid(f.nidNumber));
  put('mpoIndexNumber', checkCode(f.mpoIndexNumber));
  for (const k of ['firstJoiningDate', 'mpoEnlistingDate'] as const) {
    if (f[k] && !DATE_RE.test(f[k])) e[k] = 'Enter a valid date';
  }
  if (!bankHidden) {
    if (f.bankRoutingNumber.trim() && !ROUTING_RE.test(stripSeparators(f.bankRoutingNumber))) e.bankRoutingNumber = 'Routing number must be 9 digits';
    if (f.bankAccountNumber.trim() && !ACCOUNT_RE.test(f.bankAccountNumber.trim())) e.bankAccountNumber = 'Account number must be 6 to 24 digits';
  }
  f.education.forEach((r, i) => {
    if (r.passingYear.trim()) {
      const y = Number(r.passingYear);
      if (!Number.isInteger(y) || y < 1950 || y > 2100) e[`edu${i}.passingYear`] = 'Year must be between 1950 and 2100';
    }
  });
  return e;
}

/**
 * Track D: Bangladesh official details of a staff member / teacher
 * (GET/PUT /employee-details/:userId). Editable for ADMIN / SUPER_ADMIN,
 * read-only for everyone else who can see it (ACCOUNTANT).
 */
export const EmployeeBdDetails: React.FC<{ userId: string }> = ({ userId }) => {
  const t = useT();
  const role = useAuthStore((s) => s.user?.role);
  const canEdit = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const query = useEmployeeDetails(userId);
  const save = useSaveEmployeeDetails(userId);
  const [form, setForm] = React.useState<FormState | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const data = query.data;
  React.useEffect(() => {
    if (data) setForm(toForm(data));
  }, [data]);

  if (query.isLoading) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (query.isError || !data || !form) {
    return (
      <div className="text-sm text-slate-500 dark:text-slate-400">
        {t('Could not load Bangladesh details.')}{' '}
        <button type="button" className="text-primary-700 underline" onClick={() => query.refetch()}>{t('Retry')}</button>
      </div>
    );
  }

  const nidHidden = !!data.nidHidden;
  const bankHidden = !!data.bankHidden;
  const ro = !canEdit;

  const set = (name: keyof FormState, value: string) => {
    setForm((p) => (p ? { ...p, [name]: value } : p));
    setErrors((p) => (p[name] ? { ...p, [name]: '' } : p));
  };
  const field = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set(e.target.name as keyof FormState, e.target.value);
  const setRow = (i: number, patch: Partial<Row>) =>
    setForm((p) => (p ? { ...p, education: p.education.map((r, j) => (j === i ? { ...r, ...patch } : r)) } : p));

  const hiddenBox = (label: string) => (
    <div className="flex flex-col">
      <span className="field-label">{label}</span>
      <div className="input-field flex items-center italic text-slate-500 dark:text-slate-400 cursor-not-allowed">{t('Hidden')}</div>
    </div>
  );

  const text = (name: keyof FormState, label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <Input label={t(label)} name={name} value={form[name] as string} onChange={field} error={errors[name] ? t(errors[name]) : undefined} disabled={ro} {...extra} />
  );
  const sel = (name: keyof FormState, label: string, options: { value: string; label: string }[]) => (
    <Select label={t(label)} name={name} value={form[name] as string} onChange={field} disabled={ro} placeholder={t('Select')} options={options} />
  );

  const onSave = async () => {
    const errs = validate(form, nidHidden, bankHidden);
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error(t('Please fix the highlighted fields'));
      return;
    }
    const body: Record<string, unknown> = {
      nameBn: clean(form.nameBn),
      fatherNameEn: clean(form.fatherNameEn),
      fatherNameBn: clean(form.fatherNameBn),
      motherNameEn: clean(form.motherNameEn),
      motherNameBn: clean(form.motherNameBn),
      employmentType: clean(form.employmentType),
      firstJoiningDate: clean(form.firstJoiningDate),
      mpoStatus: clean(form.mpoStatus),
      mpoIndexNumber: clean(form.mpoIndexNumber),
      mpoEnlistingDate: clean(form.mpoEnlistingDate),
      payScaleGrade: clean(form.payScaleGrade),
      educationHistory: form.education.map((r) => ({
        degree: r.degree,
        ...(r.institution.trim() ? { institution: r.institution.trim() } : {}),
        ...(r.board.trim() ? { board: r.board.trim() } : {}),
        ...(r.subject.trim() ? { subject: r.subject.trim() } : {}),
        ...(r.passingYear.trim() ? { passingYear: Number(r.passingYear) } : {}),
        ...(r.result.trim() ? { result: r.result.trim() } : {}),
      })),
    };
    if (!nidHidden) body.nidNumber = cleanDigits(form.nidNumber);
    if (!bankHidden) {
      body.bankName = clean(form.bankName);
      body.bankBranchName = clean(form.bankBranchName);
      body.bankRoutingNumber = cleanDigits(form.bankRoutingNumber);
      body.bankAccountName = clean(form.bankAccountName);
      body.bankAccountNumber = clean(form.bankAccountNumber);
    }
    try {
      await save.mutateAsync(body);
      toast.success(t('Bangladesh details saved'));
    } catch (error: any) {
      toast.error(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || t('Failed to save Bangladesh details'));
    }
  };

  const bnText = (name: keyof FormState, label: string) =>
    text(name, label, { lang: 'bn', maxLength: 150, placeholder: 'বাংলায় লিখুন' });

  return (
    <section className="space-y-4 pt-2 border-t border-slate-200 dark:border-white/10" aria-label={t('Bangladesh details')}>
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Bangladesh details')}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {ro ? t('Read only. Official, MPO, bank and education details.') : t('Official, MPO, bank and education details. Saved separately with the button below.')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {bnText('nameBn', 'Name (Bangla)')}
        {nidHidden ? hiddenBox(t('NID Number')) : text('nidNumber', 'NID Number', { inputMode: 'numeric', maxLength: 25, placeholder: t('10, 13 or 17 digits') })}
        {text('fatherNameEn', "Father's Name (English)", { maxLength: 150 })}
        {bnText('fatherNameBn', "Father's Name (Bangla)")}
        {text('motherNameEn', "Mother's Name (English)", { maxLength: 150 })}
        {bnText('motherNameBn', "Mother's Name (Bangla)")}
        {sel('employmentType', 'Employment Type', enumOptions(EMPLOYMENT_TYPES))}
        {text('firstJoiningDate', 'First Joining Date', { type: 'date' })}
        {sel('mpoStatus', 'MPO Status', enumOptions(MPO_STATUSES))}
        {text('mpoIndexNumber', 'MPO Index Number', { maxLength: 20 })}
        {text('mpoEnlistingDate', 'MPO Enlisting Date', { type: 'date' })}
        {sel('payScaleGrade', 'Pay Scale Grade', PAY_SCALE_GRADES.map((g) => ({ value: g.value, label: `${t('Grade')} ${g.value}` })))}
      </div>

      <div>
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">{t('Bank details')}</h4>
        {bankHidden ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{hiddenBox(t('Bank details'))}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {text('bankName', 'Bank Name', { maxLength: 100 })}
            {text('bankBranchName', 'Branch Name', { maxLength: 100 })}
            {text('bankRoutingNumber', 'Routing Number', { inputMode: 'numeric', maxLength: 9, placeholder: t('9 digits') })}
            {text('bankAccountName', 'Account Name', { maxLength: 100 })}
            {text('bankAccountNumber', 'Account Number', { maxLength: 24 })}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Education history')}</h4>
          {!ro && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={form.education.length >= 12}
              onClick={() => setForm((p) => (p ? { ...p, education: [...p.education, emptyRow()] } : p))}
            >
              <Plus className="w-4 h-4 mr-1" aria-hidden /> {t('Add row')}
            </Button>
          )}
        </div>
        {form.education.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('No education records yet.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400">
                  {['Degree', 'Institution', 'Board', 'Subject', 'Passing Year', 'Result'].map((h) => (
                    <th key={h} className="pb-1 pr-2 font-medium">{t(h)}</th>
                  ))}
                  {!ro && <th className="pb-1" aria-label={t('Remove')} />}
                </tr>
              </thead>
              <tbody>
                {form.education.map((r, i) => (
                  <tr key={i} className="align-top">
                    <td className="pr-2 pb-2 min-w-[110px]">
                      <Select aria-label={t('Degree')} value={r.degree} disabled={ro} onChange={(e) => setRow(i, { degree: e.target.value })} options={enumOptions(DEGREES)} />
                    </td>
                    <td className="pr-2 pb-2 min-w-[140px]"><Input aria-label={t('Institution')} maxLength={150} disabled={ro} value={r.institution} onChange={(e) => setRow(i, { institution: e.target.value })} /></td>
                    <td className="pr-2 pb-2 min-w-[110px]"><Input aria-label={t('Board')} maxLength={100} disabled={ro} value={r.board} onChange={(e) => setRow(i, { board: e.target.value })} /></td>
                    <td className="pr-2 pb-2 min-w-[110px]"><Input aria-label={t('Subject')} maxLength={100} disabled={ro} value={r.subject} onChange={(e) => setRow(i, { subject: e.target.value })} /></td>
                    <td className="pr-2 pb-2 w-24">
                      <Input aria-label={t('Passing Year')} inputMode="numeric" maxLength={4} disabled={ro} value={r.passingYear} onChange={(e) => setRow(i, { passingYear: e.target.value })} error={errors[`edu${i}.passingYear`] ? t(errors[`edu${i}.passingYear`]) : undefined} />
                    </td>
                    <td className="pr-2 pb-2 w-24"><Input aria-label={t('Result')} maxLength={30} disabled={ro} value={r.result} onChange={(e) => setRow(i, { result: e.target.value })} /></td>
                    {!ro && (
                      <td className="pb-2">
                        <button
                          type="button"
                          aria-label={t('Remove row')}
                          className="p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg"
                          onClick={() => setForm((p) => (p ? { ...p, education: p.education.filter((_, j) => j !== i) } : p))}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!ro && (
        <div className="flex justify-end">
          <Button type="button" variant="primary" isLoading={save.isPending} onClick={onSave}>
            {save.isPending ? t('Saving…') : t('Save Bangladesh details')}
          </Button>
        </div>
      )}
    </section>
  );
};

export default EmployeeBdDetails;
