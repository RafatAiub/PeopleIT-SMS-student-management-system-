import React from 'react';
import { useAuthStore } from '@/store/authStore';
import FamilyAppointments from './FamilyAppointments';
import StaffAppointments from './StaffAppointments';

// =============================================================================
// T9 /appointments — guardians and students book; staff manage. The route is
// gated by <ProtectedRoute module="appointments"> in App.tsx.
// =============================================================================

const AppointmentsPage: React.FC = () => {
  const role = useAuthStore((s) => s.user?.role);
  return role === 'GUARDIAN' || role === 'STUDENT' ? <FamilyAppointments /> : <StaffAppointments />;
};

export default AppointmentsPage;
