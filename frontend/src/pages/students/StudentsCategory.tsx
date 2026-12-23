import React from 'react';
import { SimpleLookupManager } from '../../components/academics/SimpleLookupManager';
import { useT } from '@/i18n';

const StudentsCategory = () => {
  const t = useT();
  return (
  <SimpleLookupManager
    title="Category"
    apiBasePath="/academics/student-categories"
    description={t('Create and manage the student categories offered by the institution.')}
  />
);
};

export default StudentsCategory;
