import React from 'react';
import { useAuthStore } from '../../store/authStore';
import { PageHeader } from '../../components/ui';
import { useT } from '../../i18n';

/**
 * B047: home for a staff login whose role has no school-overview right
 * (e.g. a custom "Admission Desk" role on MANAGEMENT). Shows a greeting
 * instead of an "Access denied" error from the overview API.
 */
export const StaffHomeDashboard: React.FC = () => {
  const { user } = useAuthStore();
  const t = useT();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Welcome, {name}', { name: user?.firstName ?? '' })}
        description={t('Use the menu to open the pages your role can use.')}
      />
    </div>
  );
};

export default StaffHomeDashboard;
