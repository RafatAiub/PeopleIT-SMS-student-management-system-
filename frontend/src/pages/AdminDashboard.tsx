import React from 'react';
import { useAuthStore } from '../store/authStore';
import SuperAdminDashboard from './dashboards/SuperAdminDashboard';
import SchoolAdminDashboard from './dashboards/SchoolAdminDashboard';
import AccountantDashboard from './dashboards/AccountantDashboard';
import LibrarianDashboard from './dashboards/LibrarianDashboard';
import TransportOfficerDashboard from './dashboards/TransportOfficerDashboard';
import StaffHomeDashboard from './dashboards/StaffHomeDashboard';
import TodayPage from './today/TodayPage';
import { useMyPermissions } from '../hooks/usePermissions';
import { can } from '../lib/permissions';
import { DashboardSkeleton } from '../components/common/DashboardSkeleton';

/**
 * Entry point picking the right dashboard by role. Kept as the default export
 * so existing imports (`./pages/AdminDashboard`, and the SUPER_ADMIN-only
 * `/super-admin/institutions` route) keep working unchanged.
 */
const AdminDashboard: React.FC = () => {
  const { user } = useAuthStore();
  const perms = useMyPermissions();

  switch (user?.role) {
    case 'SUPER_ADMIN':
      return <SuperAdminDashboard />;
    case 'ACCOUNTANT':
      return <AccountantDashboard />;
    case 'LIBRARIAN':
      return <LibrarianDashboard />;
    case 'TRANSPORT_OFFICER':
      return <TransportOfficerDashboard />;
    // Principal: the "Today" action cards first, then the classic dashboard below.
    case 'ADMIN':
      return (
        <div className="space-y-8">
          <TodayPage embedded />
          <SchoolAdminDashboard />
        </div>
      );
    // MANAGEMENT, and any other staff role that falls through here.
    // B047: the overview needs reports:view; a role without it gets a plain home.
    default:
      if (perms.isLoading) return <DashboardSkeleton />;
      return can(perms.data, 'reports', 'view') ? <SchoolAdminDashboard /> : <StaffHomeDashboard />;
  }
};

export default AdminDashboard;
