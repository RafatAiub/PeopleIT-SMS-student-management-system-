import React from 'react';
import { SimpleLookupManager } from '../../components/academics/SimpleLookupManager';
import { useT } from '@/i18n';

const Medium = () => {
  const t = useT();
  return (
  <SimpleLookupManager
    title="Medium"
    apiBasePath="/academics/mediums"
    description={t('Create and manage the mediums of instruction offered by the institution.')}
  />
);
};

export default Medium;
