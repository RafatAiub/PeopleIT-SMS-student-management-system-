import React from 'react';
import { Card, DescriptionList } from '@/components/ui';
import { useT } from '@/i18n';
import { ADDRESS_PARTS, dash } from '@/lib/bdFields';

const PART_LABEL: Record<string, string> = {
  Division: 'Division',
  District: 'District',
  Upazila: 'Upazila / Thana',
  Union: 'Union / Ward',
  Village: 'Village / Road',
  PostOffice: 'Post Office',
  PostCode: 'Post Code',
};

/** Read-only "Bangladesh details" card for the student profile overview. */
export const StudentBdDetails: React.FC<{ student: any }> = ({ student }) => {
  const t = useT();
  const hidden = <span className="italic text-slate-500 dark:text-slate-400">{t('Hidden')}</span>;
  const nid = (v: unknown) => (student.nidHidden ? hidden : dash(v));
  const addr = (prefix: 'present' | 'permanent') =>
    ADDRESS_PARTS.map((p) => ({
      label: t(PART_LABEL[p]),
      value: p === 'Division' && student[`${prefix}${p}`] ? t(student[`${prefix}${p}`]) : dash(student[`${prefix}${p}`]),
    }));

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('Bangladesh details')}</h3>
      <DescriptionList
        columns={3}
        items={[
          { label: t('Name (Bangla)'), value: <span lang="bn">{dash(student.nameBn)}</span> },
          { label: t('Birth Registration No.'), value: dash(student.birthRegistrationNo) },
          { label: '', value: '' },
          { label: t("Father's Name (English)"), value: dash(student.fatherNameEn) },
          { label: t("Father's Name (Bangla)"), value: <span lang="bn">{dash(student.fatherNameBn)}</span> },
          { label: t("Father's NID"), value: nid(student.fatherNid) },
          { label: t("Mother's Name (English)"), value: dash(student.motherNameEn) },
          { label: t("Mother's Name (Bangla)"), value: <span lang="bn">{dash(student.motherNameBn)}</span> },
          { label: t("Mother's NID"), value: nid(student.motherNid) },
        ].filter((i) => i.label)}
      />
      <div>
        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">{t('Present Address')}</h4>
        <DescriptionList columns={3} items={addr('present')} />
      </div>
      <div>
        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">{t('Permanent Address')}</h4>
        <DescriptionList columns={3} items={addr('permanent')} />
      </div>
    </Card>
  );
};
