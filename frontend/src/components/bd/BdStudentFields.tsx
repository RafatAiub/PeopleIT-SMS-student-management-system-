import React from 'react';
import { Input, Select, Checkbox } from '@/components/ui/Input';
import { useT } from '@/i18n';
import {
  ADDRESS_PARTS,
  copyPresentToPermanent,
  divisionOptions,
  validateBdStudent,
  type AddressPrefix,
  type BdStudentValues,
} from '@/lib/bdFields';

interface Props {
  values: BdStudentValues;
  onChange: (next: BdStudentValues) => void;
  errors: Record<string, string>;
  setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  /** Viewer may not see parents' NIDs: show "Hidden" instead of inputs. */
  nidHidden?: boolean;
}

const PART_LABEL: Record<string, string> = {
  Division: 'Division',
  District: 'District',
  Upazila: 'Upazila / Thana',
  Union: 'Union / Ward',
  Village: 'Village / Road',
  PostOffice: 'Post Office',
  PostCode: 'Post Code',
};

/**
 * "Bangladesh details" section, shared by the admission wizard and the staff
 * edit drawer. Controlled: the parent owns values + errors.
 */
export const BdStudentFields: React.FC<Props> = ({ values, onChange, errors, setErrors, nidHidden }) => {
  const t = useT();

  const [same, setSame] = React.useState(false);

  const set = (name: string, value: string) => {
    const next = { ...values, [name]: value } as BdStudentValues;
    onChange(same && name.startsWith('present') ? copyPresentToPermanent(next) : next);
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };
  const field = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set(e.target.name, e.target.value);
  const blur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name } = e.target;
    setErrors((prev) => ({ ...prev, [name]: validateBdStudent(values, nidHidden)[name] || '' }));
  };

  const hiddenBox = (
    <div className="input-field flex items-center text-slate-500 dark:text-slate-400 italic cursor-not-allowed" aria-readonly>
      {t('Hidden')}
    </div>
  );

  const text = (name: keyof BdStudentValues, label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <Input
      key={name}
      label={t(label)}
      name={name}
      value={values[name]}
      onChange={field}
      onBlur={blur}
      error={errors[name]}
      {...extra}
    />
  );
  const bn = (name: keyof BdStudentValues, label: string) =>
    text(name, label, { lang: 'bn', maxLength: 150, placeholder: 'বাংলায় লিখুন' });

  const nid = (name: 'fatherNid' | 'motherNid', label: string) =>
    nidHidden ? (
      <div className="flex flex-col">
        <span className="field-label">{t(label)}</span>
        {hiddenBox}
      </div>
    ) : (
      text(name, label, { inputMode: 'numeric', maxLength: 25, placeholder: t('10, 13 or 17 digits') })
    );

  const address = (prefix: AddressPrefix, title: string) => (
    <div>
      <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">{t(title)}</h4>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Select
          label={t('Division')}
          name={`${prefix}Division`}
          value={values[`${prefix}Division` as keyof BdStudentValues]}
          onChange={field}
          disabled={prefix === 'permanent' && same}
          placeholder={t('Select Division')}
          options={divisionOptions()}
        />
        {ADDRESS_PARTS.filter((p) => p !== 'Division').map((p) =>
          text(`${prefix}${p}` as keyof BdStudentValues, PART_LABEL[p], {
            disabled: prefix === 'permanent' && same,
            ...(p === 'PostCode' ? { inputMode: 'numeric' as const, maxLength: 4 } : { maxLength: 120 }),
          }),
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pt-1">
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{t('Bangladesh details')}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Optional. Names in Bangla, birth registration, parents and structured addresses.')}</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {bn('nameBn', 'Name (Bangla)')}
        {text('birthRegistrationNo', 'Birth Registration No.', { inputMode: 'numeric', maxLength: 25, placeholder: t('17 digits') })}
        {text('fatherNameEn', "Father's Name (English)", { maxLength: 150 })}
        {bn('fatherNameBn', "Father's Name (Bangla)")}
        {text('motherNameEn', "Mother's Name (English)", { maxLength: 150 })}
        {bn('motherNameBn', "Mother's Name (Bangla)")}
        {nid('fatherNid', "Father's NID")}
        {nid('motherNid', "Mother's NID")}
      </div>
      {address('present', 'Present Address')}
      <Checkbox
        label={t('Same as present address')}
        checked={same}
        onChange={(e) => {
          setSame(e.target.checked);
          if (e.target.checked) onChange(copyPresentToPermanent(values));
        }}
        description={t('Copies the present address into the permanent address and keeps them in sync.')}
      />
      {address('permanent', 'Permanent Address')}
    </div>
  );
};
