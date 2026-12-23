import React from 'react';
import { SimpleLookupManager } from '../../components/academics/SimpleLookupManager';
import { useT } from '@/i18n';

const Semester = () => {
  const t = useT();
  return (
  <SimpleLookupManager
    title="Semester"
    apiBasePath="/academics/semesters"
    description={t('Create and manage academic semesters.')}
  />
);
};

export default Semester;
