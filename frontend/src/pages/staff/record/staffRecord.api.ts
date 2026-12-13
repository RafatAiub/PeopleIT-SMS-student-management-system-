import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';

// =============================================================================
// Track E — record pages data layer (/api/v1/staff-record).
//   useStaffRecord(userId)            → the staff/teacher record page
//   useStudentAssociations(studentId) → the student "Associations" panel
// =============================================================================

const KEY = ['staff-record'] as const;

export interface StaffRecordProfile {
  userId: string;
  firstName: string;
  lastName: string;
  nameBn: string | null;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  role: string;
  customRole: { id: string; name: string; nameBn: string | null } | null;
  isActive: boolean;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
  branch: { id: string; name: string } | null;
  teacherId: string | null;
  staffProfileId: string | null;
}

export interface StaffEmployment {
  employeeId: string | null;
  designation: string | null;
  department: string | null;
  staffRole: { id: string; name: string } | null;
  joiningDate: string | null;
  staffStatus: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  address: string | null;
  permanentAddress: string | null;
  qualification: string | null;
  subjectExpertise: string | null;
  canManageStudents: boolean | null;
  baseSalary: number | null;
}

export interface ClassTeacherOf {
  sectionId: string;
  sectionName: string;
  classId: string;
  className: string;
  branch: { id: string; name: string } | null;
  studentCount: number;
}

export interface TeachingSubject {
  subject: string;
  className: string;
  sectionName: string;
  periodsPerWeek: number;
}

export interface AttendanceSummary {
  month: string;
  present: number;
  absent: number;
  late: number;
  leave: number;
  halfDay: number;
  total: number;
  percentage: number | null;
  days: { date: string; status: string; checkIn: string | null; checkOut: string | null; note: string | null }[];
}

export interface LeaveRequestRow {
  id: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: string;
  reviewedAt: string | null;
  reviewerComment: string | null;
  createdAt: string;
  leaveType: { id: string; name: string; color: string | null; isPaid: boolean } | null;
}

export interface LeaveBalance {
  leaveTypeId: string;
  name: string;
  entitlement: number;
  used: number;
  pending: number;
  remaining: number;
}

export interface PayrollRow {
  id: string;
  payPeriod: string;
  baseSalary: number;
  allowances: number;
  deductions: number;
  netAmount: number;
  status: string;
  paidAt: string | null;
  paymentMethod: string | null;
  payslipNo: string | null;
  createdAt: string;
}

export interface StaffRecord {
  profile: StaffRecordProfile;
  employment: StaffEmployment;
  bdDetails: Record<string, unknown> & { nidHidden?: boolean; bankHidden?: boolean };
  classTeacherOf: ClassTeacherOf[];
  subjects: TeachingSubject[];
  periodsPerWeek: number;
  attendanceSummary: AttendanceSummary;
  leave: { year: number; requests: LeaveRequestRow[]; balances: LeaveBalance[] };
  payroll: PayrollRow[] | null;
  canSeePayroll: boolean;
  canEdit: boolean;
  canViewOthers: boolean;
  isSelf: boolean;
}

export interface StudentAssociations {
  studentId: string;
  section: { id: string; name: string; className: string } | null;
  classTeacher: { userId: string; teacherId: string; name: string; phone: string | null } | null;
  guardians: { id: string; name: string; relationship: string | null; phone: string | null; email: string | null; isPrimary: boolean }[] | null;
  family: { id: string; name: string } | null;
  siblings: { id: string; studentId: string; name: string; className: string | null; sectionName: string | null }[] | null;
  enquiry: { id: string; studentName: string; status: string; createdAt: string } | null;
  canSeeEnquiry: boolean;
}

/** HTTP status of a failed request (403 / 404 decide the error screen). */
export function errorStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

const noRetryOn4xx = (count: number, err: unknown) => {
  const s = errorStatus(err);
  return !(s && s >= 400 && s < 500) && count < 2;
};

export const useStaffRecord = (userId: string | undefined) =>
  useQuery({
    queryKey: [...KEY, 'staff', userId],
    enabled: Boolean(userId),
    retry: noRetryOn4xx,
    queryFn: async () => {
      const { data } = await apiClient.get(`/staff-record/${userId}`);
      return data?.data as StaffRecord;
    },
  });

export const useStudentAssociations = (studentId: string | undefined) =>
  useQuery({
    queryKey: [...KEY, 'student', studentId],
    enabled: Boolean(studentId),
    retry: noRetryOn4xx,
    staleTime: 30_000,
    queryFn: async () => {
      const { data } = await apiClient.get(`/staff-record/students/${studentId}/associations`);
      return data?.data as StudentAssociations;
    },
  });
