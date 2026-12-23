import React from 'react';
import { SimpleLookupManager } from '../../components/academics/SimpleLookupManager';
import { useT } from '@/i18n';

const Stream = () => {
  const t = useT();
  return (
  <SimpleLookupManager
    title="Stream"
    apiBasePath="/academics/streams"
    description={t('Create and manage academic streams (e.g. Science, Commerce, Arts).')}
  />
);
};

export default Stream;
