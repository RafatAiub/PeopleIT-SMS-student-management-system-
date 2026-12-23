import React from 'react';
import { SimpleLookupManager } from '../../components/academics/SimpleLookupManager';
import { useT } from '@/i18n';

const Shift = () => {
  const t = useT();
  return (
  <SimpleLookupManager
    title="Shift"
    apiBasePath="/academics/shifts"
    description={t('Create and manage the school shifts (e.g. Morning, Day).')}
  />
);
};

export default Shift;
