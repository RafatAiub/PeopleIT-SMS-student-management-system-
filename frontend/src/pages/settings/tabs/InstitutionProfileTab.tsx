import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Building, Save } from 'lucide-react';
import { Button, Input, Select, Textarea, Skeleton, ErrorState } from '@/components/ui';
import { useT } from '@/i18n';
import { checkBanglaName, checkCode, checkEiin, checkPostCode, divisionOptions, enumOptions } from '@/lib/bdFields';
import { useInstitutionWebsite, useUpdateInstitutionWebsite } from '../settings.queries';
import { LogoUploader } from './LogoUploader';

interface FormState {
  name: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string;
}

// Track D: Bangladesh details
const BD_KEYS = [
  'nameBn', 'eiin', 'institutionType', 'educationBoard', 'boardInstituteCode', 'boardCentreCode',
  'addressDivision', 'addressDistrict', 'addressUpazila', 'addressUnion', 'addressPostCode',
] as const;
type BdState = Record<(typeof BD_KEYS)[number], string>;
const EMPTY_BD = Object.fromEntries(BD_KEYS.map((k) => [k, ''])) as BdState;

const INSTITUTION_TYPES = [
  { value: 'PRIMARY', label: 'Primary' },
  { value: 'SECONDARY', label: 'Secondary' },
  { value: 'SCHOOL_AND_COLLEGE', label: 'School and College' },
  { value: 'COLLEGE', label: 'College' },
  { value: 'DAKHIL_ALIM', label: 'Dakhil / Alim Madrasa' },
  { value: 'QAWMI', label: 'Qawmi Madrasa' },
  { value: 'KINDERGARTEN', label: 'Kindergarten' },
  { value: 'ENGLISH_MEDIUM', label: 'English Medium' },
  { value: 'TECHNICAL', label: 'Technical' },
  { value: 'COACHING', label: 'Coaching centre' },
  { value: 'OTHER', label: 'Other' },
];
const EDUCATION_BOARDS = [
  { value: 'DHAKA', label: 'Dhaka' },
  { value: 'RAJSHAHI', label: 'Rajshahi' },
  { value: 'CUMILLA', label: 'Cumilla' },
  { value: 'JASHORE', label: 'Jashore' },
  { value: 'CHATTOGRAM', label: 'Chattogram' },
  { value: 'BARISHAL', label: 'Barishal' },
  { value: 'SYLHET', label: 'Sylhet' },
  { value: 'DINAJPUR', label: 'Dinajpur' },
  { value: 'MYMENSINGH', label: 'Mymensingh' },
  { value: 'MADRASAH', label: 'Madrasah Board' },
  { value: 'TECHNICAL', label: 'Technical Board' },
  { value: 'BEFAQ', label: 'BEFAQ (Qawmi)' },
  { value: 'OTHER_QAWMI', label: 'Other Qawmi Board' },
  { value: 'DPE', label: 'DPE (Primary)' },
  { value: 'OTHER', label: 'Other' },
];

const EMPTY: FormState = { name: '', email: '', phone: '', address: '', logoUrl: '' };

const InstitutionProfileTab: React.FC = () => {
  const t = useT();
  const [bd, setBd] = useState<BdState>(EMPTY_BD);
  const [bdErrors, setBdErrors] = useState<Record<string, string>>({});
  const { data, isLoading, isError, refetch } = useInstitutionWebsite();
  const update = useUpdateInstitutionWebsite();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (data && !hydrated) {
      setForm({
        name: data.name || '',
        email: data.email || data.contactEmail || '',
        phone: data.phone || data.contactPhone || '',
        address: data.address || '',
        logoUrl: data.logoUrl || '',
      });
      setBd(Object.fromEntries(BD_KEYS.map((k) => [k, (data as any)[k] ?? ''])) as BdState);
      setHydrated(true);
    }
  }, [data, hydrated]);

  const handleSave = () => {
    const errs: Record<string, string> = {};
    const put = (k: string, m: string) => { if (m) errs[k] = m; };
    put('nameBn', checkBanglaName(bd.nameBn));
    put('eiin', checkEiin(bd.eiin));
    put('boardInstituteCode', checkCode(bd.boardInstituteCode));
    put('boardCentreCode', checkCode(bd.boardCentreCode));
    put('addressPostCode', checkPostCode(bd.addressPostCode));
    setBdErrors(errs);
    if (Object.keys(errs).length) {
      toast.error(t('Please fix the highlighted fields'));
      return;
    }
    const bdPayload = Object.fromEntries(BD_KEYS.map((k) => [k, bd[k].trim()]));
    update.mutate({ ...form, ...bdPayload }, {
      onSuccess: () => toast.success('Institution profile updated & synced across the portal!'),
      onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to update settings'),
    });
  };

  const setBdField = (k: keyof BdState, v: string) => {
    setBd((p) => ({ ...p, [k]: v }));
    setBdErrors((p) => (p[k] ? { ...p, [k]: '' } : p));
  };
  const text = (k: keyof BdState, label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <Input label={t(label)} value={bd[k]} onChange={(e) => setBdField(k, e.target.value)} error={bdErrors[k]} {...extra} />
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-10 rounded-lg" />
        <Skeleton className="h-10 rounded-lg" />
        <Skeleton className="h-24 rounded-lg" />
      </div>
    );
  }

  if (isError) {
    return <ErrorState message="Failed to load institution settings." onRetry={refetch} />;
  }

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
        <Building className="w-5 h-5 text-blue-500 dark:text-blue-400" />
        {t('Institution Profile')}
      </h3>

      <div className="space-y-5">
        <LogoUploader value={form.logoUrl} onChange={(logoUrl) => setForm((p) => ({ ...p, logoUrl }))} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id="settings-name"
            label={t('Institution Name')}
            placeholder="e.g. MUAZ ISLAMIC SCHOOL"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          />
          <Input
            id="settings-email"
            type="email"
            label="Email Address"
            placeholder="admin@school.com"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
          />
        </div>

        <Input
          id="settings-phone"
          label={t('Phone Number')}
          placeholder="+880 1234 56789"
          value={form.phone}
          onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
        />

        <Textarea
          id="settings-address"
          label="Address"
          placeholder="Campus Street, City, Country"
          value={form.address}
          onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
          rows={3}
        />
      </div>

      {/* Track D: Bangladesh details */}
      <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-white/10">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Bangladesh details')}</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('Optional. Used on certificates, reports and board submissions.')}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {text('nameBn', 'Institution Name (Bangla)', { lang: 'bn', maxLength: 200, placeholder: 'বাংলায় লিখুন' })}
          {text('eiin', 'EIIN', { inputMode: 'numeric', maxLength: 8, placeholder: t('4 to 8 digits') })}
          <Select label={t('Institution Type')} value={bd.institutionType} onChange={(e) => setBdField('institutionType', e.target.value)} placeholder={t('Select')} options={enumOptions(INSTITUTION_TYPES)} />
          <Select label={t('Education Board')} value={bd.educationBoard} onChange={(e) => setBdField('educationBoard', e.target.value)} placeholder={t('Select')} options={enumOptions(EDUCATION_BOARDS)} />
          {text('boardInstituteCode', 'Board Institute Code', { maxLength: 20 })}
          {text('boardCentreCode', 'Board Centre Code', { maxLength: 20 })}
        </div>
        <h5 className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Institution Address')}</h5>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select label={t('Division')} value={bd.addressDivision} onChange={(e) => setBdField('addressDivision', e.target.value)} placeholder={t('Select Division')} options={divisionOptions()} />
          {text('addressDistrict', 'District', { maxLength: 120 })}
          {text('addressUpazila', 'Upazila / Thana', { maxLength: 120 })}
          {text('addressUnion', 'Union / Ward', { maxLength: 120 })}
          {text('addressPostCode', 'Post Code', { inputMode: 'numeric', maxLength: 4 })}
        </div>
      </div>

      <div className="pt-2 flex justify-end">
        <Button variant="gradient" onClick={handleSave} isLoading={update.isPending} type="button">
          <Save className="w-4 h-4" />
          {update.isPending ? t('Saving...') : t('Save Changes')}
        </Button>
      </div>
    </div>
  );
};

export default InstitutionProfileTab;
