import React from 'react';
import { useT } from '../../i18n';
import { checkBanglaName } from '../../lib/bdFields';
import { SimpleLookupManager } from '../../components/academics/SimpleLookupManager';

// GET /curriculum/subjects requires a `className` query param and returns
// SubjectOffering rows (subjectName/label/paper/...) for mark entry — not
// the flat Subject catalogue this page manages. GET /curriculum/subjects/catalog
// is the un-scoped Subject { id, name } list added alongside the
// POST/PUT/DELETE /curriculum/subjects routes for this page.
const Subjects = () => {
  const t = useT();
  return (
  <SimpleLookupManager
    extraFields={[
      { key: 'code', label: t('Subject Code'), maxLength: 10, showInList: true, validate: (v) => (/^[A-Za-z0-9]{1,10}$/.test(v) ? '' : t('Use up to 10 letters or digits')) },
      { key: 'nameBn', label: t('Name (Bangla)'), maxLength: 150, lang: 'bn', placeholder: 'বাংলায় লিখুন', showInList: true, validate: checkBanglaName },
    ]}
    title="Subject"
    apiBasePath="/curriculum/subjects"
    listPath="/curriculum/subjects/catalog"
    getDisplayName={(item) => item.name ?? ''}
    description={t('Create and manage the subject catalogue offered by the institution.')}
  />
  );
};

export default Subjects;
