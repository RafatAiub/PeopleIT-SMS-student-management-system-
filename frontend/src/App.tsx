import React from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuthStore } from './store/authStore';
import { Sidebar } from './components/Layout/Sidebar';
import { MobileBottomNav } from './components/Layout/MobileBottomNav';
import { Header } from './components/Layout/Header';
import toast, { Toaster } from 'react-hot-toast';
import { translate } from './i18n';
import { useUiStore } from './store/uiStore';
import { useEffect } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { SupportBanner } from './components/common/SupportBanner';
import { SubscriptionBanner } from './components/common/SubscriptionBanner';
import { SubscriptionInactiveNotice } from './components/common/SubscriptionInactiveNotice';
import { CommandPalette } from './components/Layout/CommandPalette';
import { useMySubscription } from './hooks/useBilling';
import { usePlatformBillingStatus } from './hooks/usePlatformBilling';
import { PlatformBillingBanner } from './pages/billing/platform/PlatformBillingBanner';
import { shouldShowDisabledScreen } from './pages/billing/platform/platformBilling.logic';
import apiClient from './api/client';
import { ModuleGate } from './components/common/ModuleGate';
import { useMyPermissions } from './hooks/usePermissions';
import { canOpen } from './lib/permissions';
import { PlanRouteGate } from '@/components/saas/PlanRouteGate';

// Helper wrapper for React.lazy to auto-recover when deployment chunk filenames change
const lazyWithRetry = (importFn: () => Promise<any>) =>
  React.lazy(async () => {
    try {
      const component = await importFn();
      sessionStorage.removeItem('chunk_reload_retry');
      return component;
    } catch (error: any) {
      const isRefreshed = sessionStorage.getItem('chunk_reload_retry');
      if (!isRefreshed) {
        sessionStorage.setItem('chunk_reload_retry', 'true');
        window.location.reload();
      }
      throw error;
    }
  });

// Lazy load pages for performance with auto chunk-reload retry
const Login = lazyWithRetry(() => import('./pages/Login'));
const AdminDashboard = lazyWithRetry(() => import('./pages/AdminDashboard'));
const TodayPage = lazyWithRetry(() => import('./pages/today/TodayPage'));
const TeacherDashboard = lazyWithRetry(() => import('./pages/TeacherDashboard'));
const GuardianDashboard = lazyWithRetry(() => import('./pages/GuardianDashboard'));
const StudentList = lazyWithRetry(() => import('./pages/students/StudentList'));
const StudentsAdmission = lazyWithRetry(() => import('./pages/students/StudentsAdmission'));
const OnlineRegistrations = lazyWithRetry(() => import('./pages/students/OnlineRegistrations'));
const AddNewTeacher = lazyWithRetry(() => import('./pages/teacher/AddNewTeacher'));
const TeacherDetails = lazyWithRetry(() => import('./pages/teacher/TeacherDetails'));
const ParentsList = lazyWithRetry(() => import('./pages/parents/ParentsList'));
const StaffRoles = lazyWithRetry(() => import('./pages/staff/StaffRoles'));
const StaffList = lazyWithRetry(() => import('./pages/staff/StaffList'));
const StaffRecord = lazyWithRetry(() => import('./pages/staff/record/StaffRecord')); // Track E
const CreateTimetable = lazyWithRetry(() => import('./pages/timetable/CreateTimetable'));
const ClassTimetable = lazyWithRetry(() => import('./pages/timetable/ClassTimetable'));
const TeacherTimetable = lazyWithRetry(() => import('./pages/timetable/TeacherTimetable'));
const AttendanceMonthly = lazyWithRetry(() => import('./pages/attendance/AttendanceMonthly'));
const AttendanceReport = lazyWithRetry(() => import('./pages/attendance/AttendanceReport'));
const AssignFeesClasses = lazyWithRetry(() => import('./pages/fees/AssignFeesClasses'));
const FeesTransactionLogs = lazyWithRetry(() => import('./pages/fees/FeesTransactionLogs'));
// P4 dues dashboard, fee reports, dues restrictions
const DuesPage = lazyWithRetry(() => import('./pages/fees/dues/DuesPage'));
const FeeReportsPage = lazyWithRetry(() => import('./pages/fees/dues/FeeReportsPage'));
const FeeRestrictedNotice = lazyWithRetry(() => import('./pages/fees/dues/FeeRestrictedNotice'));
// Web push opt-in card (lazy: keeps it off the first-load bundle).
const PushOptInCard = lazyWithRetry(() => import('./components/push/PushOptInCard'));
const CollectFeePage = lazyWithRetry(() => import('./pages/fees/collect/CollectFeePage')); // P2
const CustomNotifications = lazyWithRetry(() => import('./pages/communication/CustomNotifications'));
const SystemUpdate = lazyWithRetry(() => import('./pages/settings/SystemUpdate'));
const AddBulkData = lazyWithRetry(() => import('./pages/students/AddBulkData'));
const StudentsCategory = lazyWithRetry(() => import('./pages/students/StudentsCategory'));
const AssignRollNo = lazyWithRetry(() => import('./pages/students/AssignRollNo'));
const GenerateResult = lazyWithRetry(() => import('./pages/students/GenerateResult'));
const ResetPassword = lazyWithRetry(() => import('./pages/students/ResetPassword'));
const InvoiceList = lazyWithRetry(() => import('./pages/fees/InvoiceList'));
const MyInvoices = lazyWithRetry(() => import('./pages/fees/MyInvoices'));
const AttendanceEntry = lazyWithRetry(() => import('./pages/attendance/AttendanceEntry'));
const MarksEntry = lazyWithRetry(() => import('./pages/results/MarksEntry'));
const MyExamResults = lazyWithRetry(() => import('./pages/results/MyExamResults'));
const ManageExam = lazyWithRetry(() => import('./pages/exams/ManageExam'));
const ExamTimetable = lazyWithRetry(() => import('./pages/exams/ExamTimetable'));
const MyExamRoutine = lazyWithRetry(() => import('./pages/exams/MyExamRoutine'));
const ExamResult = lazyWithRetry(() => import('./pages/exams/ExamResult'));
const AdmitCards = lazyWithRetry(() => import('./pages/exams/AdmitCards')); // gap review F
const SeatPlan = lazyWithRetry(() => import('./pages/exams/SeatPlan'));
const TimetableGrid = lazyWithRetry(() => import('./pages/timetables/TimetableGrid'));
const Lacture = lazyWithRetry(() => import('./pages/lacture/Lacture'));
const MyLectureMaterials = lazyWithRetry(() => import('./pages/lacture/MyLectureMaterials'));
const NoticeBoard = lazyWithRetry(() => import('./pages/notices/NoticeBoard'));
const LibraryManagement = lazyWithRetry(() => import('./pages/library/LibraryManagement'));
const MyLibraryIssues = lazyWithRetry(() => import('./pages/library/MyLibraryIssues'));
const TransportManagement = lazyWithRetry(() => import('./pages/transport/TransportManagement'));
const MyTransportAssignment = lazyWithRetry(() => import('./pages/transport/MyTransportAssignment'));
const HrPayrollManagement = lazyWithRetry(() => import('./pages/hr/HrPayrollManagement'));
const LeaveSettings = lazyWithRetry(() => import('./pages/leave/LeaveSettings'));
const LeaveReport = lazyWithRetry(() => import('./pages/leave/LeaveReport'));
const LeaveRequestManagement = lazyWithRetry(() => import('./pages/leave/LeaveRequestManagement'));
const MyLeaveRequests = lazyWithRetry(() => import('./pages/leave/MyLeaveRequests'));
const ManageHoliday = lazyWithRetry(() => import('./pages/holidays/ManageHoliday'));
const SessionYears = lazyWithRetry(() => import('./pages/academics/SessionYears'));
const Events = lazyWithRetry(() => import('./pages/events/Events'));
const AiInsights = lazyWithRetry(() => import('./pages/ai/AiInsights'));
const AiHub = lazyWithRetry(() => import('./pages/ai/AiHub'));
const AiDrafts = lazyWithRetry(() => import('./pages/ai/AiDrafts'));
const KnowledgeBase = lazyWithRetry(() => import('./pages/ai/KnowledgeBase'));
const AiSettingsPage = lazyWithRetry(() => import('./pages/ai/AiSettingsPage')); // Track H
const FeeRecoveryPage = lazyWithRetry(() => import('./pages/ai/FeeRecoveryPage')); // ai-fee-recovery
const AiUsagePage = lazyWithRetry(() => import('./pages/ai/AiUsagePage')); // Track H
const GuardianChat = lazyWithRetry(() => import('./pages/ai/GuardianChat'));
const AdmissionAssistant = lazyWithRetry(() => import('./pages/ai/AdmissionAssistant'));
const WebsiteBuilder = lazyWithRetry(() => import('./pages/website/WebsiteBuilder'));
const SitePageEditor = lazyWithRetry(() => import('./pages/website/editor/PageEditor'));
const PublicSiteRoutes = lazyWithRetry(() => import('./site/PublicSite').then((m) => ({ default: m.PublicSiteRoutes })));
const Reports = lazyWithRetry(() => import('./pages/reports/Reports'));
const Messages = lazyWithRetry(() => import('./pages/communication/Messages'));
const Users = lazyWithRetry(() => import('./pages/users/Users'));
const Settings = lazyWithRetry(() => import('./pages/settings/Settings'));
const DesignSystem = lazyWithRetry(() => import('./pages/design-system/DesignSystem'));
const StudentDashboard = lazyWithRetry(() => import('./pages/dashboards/StudentDashboard'));
const StudentProfile = lazyWithRetry(() => import('./pages/students/profile/StudentProfile'));
const DemoCheckout = lazyWithRetry(() => import('./pages/fees/DemoCheckout'));
const CampaignsPage = lazyWithRetry(() => import('./pages/communication/campaigns/CampaignsPage'));
const EnquiriesPage = lazyWithRetry(() => import('./pages/admissions/EnquiriesPage'));
const MyCrmTasksPage = lazyWithRetry(() => import('./pages/admissions/MyTasksPage'));
const TrashPage = lazyWithRetry(() => import('./pages/settings/trash/TrashPage'));
// T17: Settings → Properties replaces the Wave C custom fields page (old URL redirects).
const PropertiesSettings = lazyWithRetry(() => import('./pages/settings/properties/PropertiesSettings'));
const CustomFieldsRedirect = lazyWithRetry(() => import('./pages/settings/properties/CustomFieldsRedirect'));
const GradingScales = lazyWithRetry(() => import('./pages/grading/GradingScales'));
const Promotion = lazyWithRetry(() => import('./pages/promotion/Promotion'));
const MeritList = lazyWithRetry(() => import('./pages/results/MeritList'));
const ClassPerformance = lazyWithRetry(() => import('./pages/results/ClassPerformance'));
const TranscriptPage = lazyWithRetry(() => import('./pages/results/TranscriptPage'));
const StaffAttendancePage = lazyWithRetry(() => import('./pages/staff-attendance/StaffAttendancePage'));
const MyStaffAttendance = lazyWithRetry(() => import('./pages/staff-attendance/MyStaffAttendance'));
const SubjectAttendancePage = lazyWithRetry(() => import('./pages/subject-attendance/SubjectAttendancePage'));
const QrKioskPage = lazyWithRetry(() => import('./pages/qr/QrKioskPage'));
const QrCodesPage = lazyWithRetry(() => import('./pages/qr/QrCodesPage'));
const MyQrCode = lazyWithRetry(() => import('./pages/qr/MyQrCode'));
const InventoryHub = lazyWithRetry(() => import('./pages/inventory/InventoryHub'));
const AnalyticsHub = lazyWithRetry(() => import('./pages/analytics/AnalyticsHub'));
const ScheduledReports = lazyWithRetry(() => import('./pages/analytics/ScheduledReports'));
const SetupWizard = lazyWithRetry(() => import('./pages/onboarding/SetupWizard'));
const QuickStart = lazyWithRetry(() => import('./pages/onboarding/QuickStart'));
const DeveloperSettings = lazyWithRetry(() => import('./pages/developer/DeveloperSettings'));
const DataExport = lazyWithRetry(() => import('./pages/data-export/DataExport'));
const UsageReport = lazyWithRetry(() => import('./pages/usage/UsageReport'));
const SupportTickets = lazyWithRetry(() => import('./pages/support/SupportTickets'));
const HelpCenter = lazyWithRetry(() => import('./pages/help/HelpCenter'));
const WhatsNew = lazyWithRetry(() => import('./pages/help/WhatsNew'));
const PlatformSupportConsole = lazyWithRetry(() => import('./pages/support/PlatformSupportConsole'));
const PlatformUsageReport = lazyWithRetry(() => import('./pages/usage/PlatformUsageReport'));
const PublicEnquiryPage = lazyWithRetry(() => import('./pages/admissions/PublicEnquiryPage'));
const ApplicationStatusPage = lazyWithRetry(() => import('./pages/admissions/ApplicationStatusPage'));
const SupportAccessPortal = lazyWithRetry(() => import('./pages/superadmin/SupportAccessPortal'));
const AuditLogsPortal = lazyWithRetry(() => import('./pages/superadmin/AuditLogsPortal'));
const SystemHealthPortal = lazyWithRetry(() => import('./pages/superadmin/SystemHealthPortal'));
const EmailDeliveryPortal = lazyWithRetry(() => import('./pages/superadmin/EmailDeliveryPortal'));
const InstitutionApplications = lazyWithRetry(() => import('./pages/superadmin/InstitutionApplications'));
const AuthorizedEmails = lazyWithRetry(() => import('./pages/superadmin/AuthorizedEmails'));
const ApplyInstitution = lazyWithRetry(() => import('./pages/public/ApplyInstitution'));
const StudentRegistration = lazyWithRetry(() => import('./pages/public/StudentRegistration'));
const RequestDemo = lazyWithRetry(() => import('./pages/public/RequestDemo'));
const Landing = lazyWithRetry(() => import('./pages/public/Landing'));
const TermsPage = lazyWithRetry(() => import('./pages/legal/LegalPage').then((m) => ({ default: m.TermsPage })));
const PrivacyPage = lazyWithRetry(() => import('./pages/legal/LegalPage').then((m) => ({ default: m.PrivacyPage })));
const RefundPage = lazyWithRetry(() => import('./pages/legal/LegalPage').then((m) => ({ default: m.RefundPage })));
// Play Store requires a public account-deletion page.
const DeleteAccountPage = lazyWithRetry(() => import('./pages/legal/LegalPage').then((m) => ({ default: m.DeleteAccountPage })));
const Register = lazyWithRetry(() => import('./pages/Register'));
const VerifyEmail = lazyWithRetry(() => import('./pages/VerifyEmail'));
// Distinct from the students/ResetPassword page above, which is an admin tool
// for resetting a *student's* password. This one is the public flow reached
// from the link in a password-reset email.
const AuthResetPassword = lazyWithRetry(() => import('./pages/ResetPassword'));
const Leads = lazyWithRetry(() => import('./pages/superadmin/Leads'));
const IdCardTemplateBuilder = lazyWithRetry(() => import('./pages/idcards/IdCardTemplateBuilder'));
const IdCardDesigner = lazyWithRetry(() => import('./pages/idcards/IdCardDesigner'));
const IdCardGenerate = lazyWithRetry(() => import('./pages/idcards/IdCardGenerate'));
const MyIdCard = lazyWithRetry(() => import('./pages/idcards/MyIdCard'));
const VerifyIdCard = lazyWithRetry(() => import('./pages/idcards/VerifyIdCard'));
const VerifyAdmitCard = lazyWithRetry(() => import('./pages/exams/VerifyAdmitCard'));
const CheckoutResult = lazyWithRetry(() => import('./pages/billing/CheckoutResult'));
const PaymentReceipt = lazyWithRetry(() => import('./pages/billing/PaymentReceipt'));
// P1 platform billing (monthly PeopleNIT bill)
const BillingHome = lazyWithRetry(() => import('./pages/billing/BillingHome'));
const PlatformDemoCheckout = lazyWithRetry(() => import('./pages/billing/platform/PlatformDemoCheckout'));
const PayLinkRedirect = lazyWithRetry(() => import('./pages/billing/platform/PayLinkRedirect'));
const InvoicePrintView = lazyWithRetry(() => import('./pages/billing/platform/InvoicePrintView'));
const AccountDisabled = lazyWithRetry(() => import('./pages/billing/platform/AccountDisabled'));
// T1 donations (module islamic.donations)
const DonationsPage = lazyWithRetry(() => import('./pages/donations/DonationsPage'));
const DonationReceipt = lazyWithRetry(() => import('./pages/donations/DonationReceipt'));
const MyDonations = lazyWithRetry(() => import('./pages/donations/MyDonations'));
// T8 general ledger (every school)
const LedgerPage = lazyWithRetry(() => import('./pages/ledger/LedgerPage'));
// P5 SMS credits
const SmsCreditsPage = lazyWithRetry(() => import('./pages/sms/SmsCreditsPage'));
const SmsDemoCheckout = lazyWithRetry(() => import('./pages/sms/SmsDemoCheckout'));
const SmsReceipt = lazyWithRetry(() => import('./pages/sms/SmsReceipt'));
const SuperAdminSmsPage = lazyWithRetry(() => import('./pages/sms/SuperAdminSmsPage'));
// T2 character (module islamic.character)
const CharacterPage = lazyWithRetry(() => import('./pages/character/CharacterPage'));
const MyCharacter = lazyWithRetry(() => import('./pages/character/MyCharacter'));
// T15 hifz (module islamic.hifz)
const HifzPage = lazyWithRetry(() => import('./pages/hifz/HifzPage'));
const MyHifz = lazyWithRetry(() => import('./pages/hifz/MyHifz'));
// Coaching mode (module coaching)
const CoachingBatches = lazyWithRetry(() => import('./pages/coaching/BatchesPage'));
const CoachingBatchDetail = lazyWithRetry(() => import('./pages/coaching/BatchDetailPage'));
const CoachingTutorPay = lazyWithRetry(() => import('./pages/coaching/TutorPayPage'));
// Tutor sessions & payouts (module tutor_payouts)
const TutorSessionsPage = lazyWithRetry(() => import('./pages/coaching/TutorSessionsPage'));
const TutorPayoutsPage = lazyWithRetry(() => import('./pages/coaching/PayoutsPage'));
const MyPayoutsPage = lazyWithRetry(() => import('./pages/coaching/MyPayoutsPage'));
// T9 parent-teacher appointments (module appointments)
const AppointmentsPage = lazyWithRetry(() => import('./pages/appointments/AppointmentsPage'));
// class-discussions (module class_discussions)
const ClassFeedPage = lazyWithRetry(() => import('./pages/class-discussions/ClassFeedPage'));
// report-builder (module report_builder)
const ReportBuilderPage = lazyWithRetry(() => import('./pages/reports/builder/ReportBuilderPage'));
// T3 family profile (all schools)
const FamilyPage = lazyWithRetry(() => import('./pages/families/FamilyPages').then((m) => ({ default: m.FamilyPage })));
const FamiliesList = lazyWithRetry(() => import('./pages/families/FamilyPages').then((m) => ({ default: m.FamiliesList })));
const MyFamily = lazyWithRetry(() => import('./pages/families/FamilyPages').then((m) => ({ default: m.MyFamily })));
const FamilyDemoCheckout = lazyWithRetry(() => import('./pages/families/FamilyPages').then((m) => ({ default: m.FamilyDemoCheckout })));
const SubscriptionBillingPortal = lazyWithRetry(() => import('./pages/superadmin/SubscriptionBillingPortal'));
// school-groups: super admin portal + members' numbers-only dashboard
const SchoolGroupsPortal = lazyWithRetry(() => import('./pages/superadmin/SchoolGroupsPortal'));
const GroupDashboardPage = lazyWithRetry(() => import('./pages/school-groups/GroupDashboardPage'));
const Medium = lazyWithRetry(() => import('./pages/academics/Medium'));
const Stream = lazyWithRetry(() => import('./pages/academics/Stream'));
const Shift = lazyWithRetry(() => import('./pages/academics/Shift'));
const Semester = lazyWithRetry(() => import('./pages/academics/Semester'));
const Subjects = lazyWithRetry(() => import('./pages/academics/Subjects'));
const Classes = lazyWithRetry(() => import('./pages/academics/Classes'));
const Sections = lazyWithRetry(() => import('./pages/academics/Sections'));
const AssignClassTeacher = lazyWithRetry(() => import('./pages/academics/AssignClassTeacher'));
const AssignStudentClass = lazyWithRetry(() => import('./pages/academics/AssignStudentClass'));

// Protected Route Wrapper
// `module` (T0): a module-switch key (lib/modules.ts); while the school has it
// switched off the route redirects to the dashboard.
// B058/B117: say why a page bounced instead of a silent jump to the dashboard.
const DeniedRedirect = () => {
  useEffect(() => {
    toast.error(translate("You don't have access to that page."), { id: 'route-denied' });
  }, []);
  return <Navigate to="/" replace />;
};

// "/" — visitors who are not signed in see the public front page; signed-in
// users get their dashboard. Other protected paths still send visitors to /login.
const HomeRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, hasHydrated } = useAuthStore();
  if (hasHydrated && !isAuthenticated) return <Landing />;
  return <>{children}</>;
};

const ProtectedRoute = ({ children, allowedRoles, module }: { children: React.ReactNode, allowedRoles?: string[], module?: string }) => {
  const { isAuthenticated, user, hasHydrated, supportSession } = useAuthStore();
  const location = useLocation();
  // Called unconditionally at the top, before any of this component's early
  // returns below — hooks can't be conditional. Internally gated via
  // `enabled: user?.role === 'ADMIN'` (see useBilling.ts) so it never fires
  // a network request for non-ADMIN roles; `data` is simply `undefined`
  // until then, which the paywall check below treats as "not paywalled".
  const { data: subscription } = useMySubscription();
  // P1: platform billing status (every school role) — DISABLED gate below.
  const { data: platformStatus } = usePlatformBillingStatus();
  const { data: perms, isLoading: permsLoading } = useMyPermissions();

  // The auth store hydrates from sessionStorage asynchronously — on a hard
  // refresh, isAuthenticated is briefly false before hydration completes.
  // Wait rather than redirecting to /login, or a logged-in user gets
  // bounced for a frame on every page reload.
  if (!hasHydrated) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50 dark:bg-surface-900">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // T6: the role grid narrows a page (a right removed from the role), and a
  // right ticked beyond the role's default opens pages ADMIN may use — the
  // same rule the API applies. While /me/permissions loads, roles decide.
  if (user && !canOpen(location.pathname, allowedRoles, user.role, perms)) {
    // B065: wait for /me/permissions before refusing — a custom role's extra
    // rights are only known once it arrives (a hard refresh used to bounce).
    if (permsLoading && user.institutionId) return <PermsLoading />;
    return <DeniedRedirect />;
  }

  // Super Admin navigation restriction (bypassed during active support session)
  if (user?.role === 'SUPER_ADMIN' && !supportSession) {
    const allowedSuperAdminPaths = [
      '/',
      '/users',
      '/super-admin/institutions',
      '/super-admin/billing',
      '/super-admin/support-access',
      '/super-admin/audit-logs',
      '/super-admin/system-health',
      '/super-admin/email',
      '/super-admin/applications',
      '/super-admin/authorized-emails',
      '/super-admin/leads',
      '/super-admin/sms',
      '/super-admin/school-groups', // school-groups
    ];
    if (!allowedSuperAdminPaths.some((path) => location.pathname === path || location.pathname.startsWith(path))) {
      return <Navigate to="/" replace />;
    }
  }

  // Tenant-admin subscription paywall gate — UX-only convenience redirect,
  // NOT the security boundary: the backend's tenant.middleware.ts enforces
  // the real paywall on every request regardless of what the frontend
  // renders here. Fails OPEN (no redirect) while `subscription` is still
  // undefined/loading, so a slow/failed fetch never blocks navigation.
  // Exact string match on pathname (not startsWith) — only these two
  // literal billing paths are exempt from the redirect.
  // P0: only a RESTRICTED (expired/cancelled) subscription redirects — GRACE
  // keeps full access (the banner still warns). Falls back to the effective
  // status for an older API without `accessLevel`.
  const BILLING_ALLOWED_PATHS = ['/billing', '/billing/checkout-result'];
  const isRestricted = subscription
    ? subscription.accessLevel
      ? subscription.accessLevel === 'RESTRICTED'
      : subscription.status === 'EXPIRED' || subscription.status === 'CANCELLED'
    : false;
  // P1: a DISABLED school (unpaid platform bill, or switched off) — every
  // role goes to the "account disabled" screen; ADMIN may still open Billing.
  // Support sessions opened by a super admin are never redirected.
  if (!supportSession && shouldShowDisabledScreen(platformStatus?.accessLevel, user?.role, location.pathname)) {
    return <Navigate to="/account-disabled" replace />;
  }
  if (user?.role === 'ADMIN' && isRestricted && !platformStatus?.hasProfile && !BILLING_ALLOWED_PATHS.includes(location.pathname)) {
    return <Navigate to="/billing" replace />;
  }

  if (module) {
    return <ModuleGate module={module} redirectTo="/">{children}</ModuleGate>;
  }

  return <>{children}</>;
};

const PermsLoading = () => (
  <div className="h-screen w-screen flex items-center justify-center bg-slate-50 dark:bg-surface-900">
    <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-500"></div>
  </div>
);

/** B065: role-branching routes use the resolved rights too, not only the base role. */
function useRouteAllowed(path: string, roles: string[]): boolean | null {
  const { user } = useAuthStore();
  const { data: perms, isLoading } = useMyPermissions();
  if (!user) return false;
  if (canOpen(path, roles, user.role, perms)) return true;
  return isLoading && user.institutionId ? null : false;
}

// Library route branches by role: staff manage the catalog, students/guardians see a read-only issues view
const LibraryRoute = () => {
  const { user } = useAuthStore();
  if (user?.role === 'STUDENT' || user?.role === 'GUARDIAN') {
    return <MyLibraryIssues />;
  }
  // Staff screen only for roles the API allows; others go home instead of a page of 403s.
  if (!user || !['SUPER_ADMIN', 'ADMIN', 'LIBRARIAN'].includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return <LibraryManagement />;
};

// Transport route branches by role: staff manage routes/vehicles, students/guardians see a read-only assignment view
const TransportRoute = () => {
  const { user } = useAuthStore();
  if (user?.role === 'STUDENT' || user?.role === 'GUARDIAN') {
    return <MyTransportAssignment />;
  }
  if (!user || !['SUPER_ADMIN', 'ADMIN', 'TRANSPORT_OFFICER'].includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return <TransportManagement />;
};

// Results route branches by role: staff enter/manage grades, students/guardians see a read-only "my exam results" view
const ResultsRoute = () => {
  const { user } = useAuthStore();
  if (user?.role === 'STUDENT' || user?.role === 'GUARDIAN') {
    return <MyExamResults />;
  }
  return <MarksEntry />;
};

// B007: students and guardians get a read-only exam routine, never the admin form.
const ExamTimetableRoute = () => {
  const { user } = useAuthStore();
  if (user?.role === 'STUDENT' || user?.role === 'GUARDIAN') {
    return <MyExamRoutine />;
  }
  return <ExamTimetable />;
};

// Lecture materials route branches by role: staff (admin/teacher) manage materials, students/guardians see a read-only view scoped to their own class/section
const LectureRoute = () => {
  const { user } = useAuthStore();
  if (user?.role === 'STUDENT' || user?.role === 'GUARDIAN') {
    return <MyLectureMaterials />;
  }
  return <Lacture />;
};

// Fees route branches by role: staff/accountant manage invoices & categories, students/guardians see a read-only "my invoices" + pay view
const FeesRoute = () => {
  const { user } = useAuthStore();
  const ok = useRouteAllowed('/fees', ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']);
  if (user?.role === 'STUDENT' || user?.role === 'GUARDIAN') {
    return <MyInvoices />;
  }
  if (ok === null) return <PermsLoading />;
  if (!ok) return <Navigate to="/" replace />;
  return <InvoiceList />;
};

// Leave Request route branches by role: Admin reviews/acts on every staff leave
// request, every other self-service role gets "apply & track my own leave"
const LeaveRequestRoute = () => {
  const { user } = useAuthStore();
  if (user?.role === 'ADMIN') {
    return <LeaveRequestManagement audience="STAFF" />;
  }
  return <MyLeaveRequests audience="STAFF" />;
};

// Student Leave route branches by role: Admin reviews/acts on every student
// leave request (same admin review UI, scoped to STUDENT applicants, no
// leave-type concept), a Student gets the same self-service "apply & track
// my own leave" component staff use, in its no-leave-type mode.
const StudentLeaveRoute = () => {
  const { user } = useAuthStore();
  if (user?.role === 'ADMIN') {
    return <LeaveRequestManagement audience="STUDENT" />;
  }
  return <MyLeaveRequests audience="STUDENT" />;
};

// Layout Wrapper
const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  const { mobileMenuOpen, setMobileMenuOpen } = useUiStore();

  return (
    <div className="flex h-dvh overflow-hidden text-slate-900 dark:text-slate-100" style={{ background: 'var(--bg-canvas)' }}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-white focus:text-slate-900 focus:shadow-lg">
        Skip to content
      </a>
      <CommandPalette />
      {/* Desktop Sidebar */}
      <div className="hidden md:flex md:flex-shrink-0 h-full">
        <Sidebar />
      </div>

      {/* Mobile Sidebar overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-950/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            {/* Sidebar drawer content */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 350, damping: 35 }}
              className="relative w-72 max-w-[85vw] h-full shadow-2xl"
            >
              <Sidebar isMobile={true} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Phone bottom bar (gap review C-mobile): the scroll area ends above
          it, so sticky footers and the last row never hide behind it.
          --mobile-nav-offset lifts fixed bottom bars (attendance save bar). */}
      <div className="flex flex-col flex-1 min-w-0 has-mobile-nav">
      <div className="relative flex flex-col flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <SupportBanner />
        <SubscriptionBanner />
        <SubscriptionInactiveNotice />
        <PlatformBillingBanner />
        <React.Suspense fallback={null}><FeeRestrictedNotice /></React.Suspense>
        <Header />
        <React.Suspense fallback={null}><PushOptInCard /></React.Suspense>

        {/* Main Content */}
        <motion.main
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          id="main-content"
          tabIndex={-1}
          className="w-full max-w-[1440px] mx-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8 focus:outline-none"
        >
          <ErrorBoundary><PlanRouteGate>{children}</PlanRouteGate></ErrorBoundary>
        </motion.main>
      </div>
      <MobileBottomNav />
      </div>
    </div>
  );
};

const DashboardRouter = () => {
  const { user } = useAuthStore();
  if (user?.role === 'STUDENT') {
    return <StudentDashboard />;
  }
  if (user?.role === 'GUARDIAN') {
    return <GuardianDashboard />;
  }
  if (user?.role === 'TEACHER') {
    return <TeacherDashboard />;
  }
  return <AdminDashboard />;
};

// Route Configuration
const App = () => {
  const { theme, setInstitutionBranding } = useUiStore();
  const { isAuthenticated, user, supportSession } = useAuthStore();
  const location = useLocation();

  // Institution branding (logo/name) is cleared on every fresh login and
  // support-session change (authStore) to stop a previous institution's
  // branding leaking across sessions/roles. That means something has to
  // re-fetch it exactly once per session — relying on Settings.tsx's own
  // mount effect left every other page branding-less until a user happened
  // to visit Settings. A bare Super Admin (no institution context) has
  // nothing to fetch unless actively impersonating one.
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (user.role === 'SUPER_ADMIN' && !supportSession) return;

    let cancelled = false;
    apiClient
      .get('/institution/website')
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        if (data) setInstitutionBranding(data.logoUrl || null, data.name || null);
      })
      .catch(() => {
        // Non-critical — sidebar/header just fall back to the platform mark.
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id, supportSession?.institution?.id]);

  useEffect(() => {
    const applyTheme = () => {
      const isDark = 
        theme === 'dark' || 
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    applyTheme();

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      mediaQuery.addEventListener('change', applyTheme);
      return () => mediaQuery.removeEventListener('change', applyTheme);
    }
  }, [theme]);

  return (
    <React.Suspense fallback={<div role="status" className="h-dvh w-screen flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400" style={{ background: 'var(--bg-canvas)' }}>
      <span className="w-9 h-9 rounded-full border-2 border-primary-500 border-t-transparent animate-spin" />
      Loading PeopleNIT SMS…
    </div>}>
      <Toaster 
        position="top-right" 
        gutter={8}
        containerStyle={{ top: 72 }}
        toastOptions={{
          duration: 4000,
          className: 'text-sm font-medium',
          style: {
            background: 'var(--bg-card)',
            color: 'var(--fg-default)',
            border: '1px solid var(--border-default)',
            borderRadius: '10px',
            boxShadow: '0 12px 32px rgb(20 20 20 / 0.12)',
            padding: '10px 14px',
            maxWidth: 420,
          },
          success: { iconTheme: { primary: '#047857', secondary: '#ffffff' } },
          error: { iconTheme: { primary: '#DC2626', secondary: '#ffffff' } },
        }}
      />
      <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/login" element={<Login />} />
        <Route path="/apply" element={<ApplyInstitution />} />
        <Route path="/signup" element={<ApplyInstitution />} />
        <Route path="/apply-admission" element={<StudentRegistration />} />
        <Route path="/admission-enquiry" element={<PublicEnquiryPage />} />
        <Route path="/admission-status" element={<ApplicationStatusPage />} />
        <Route path="/admission-assistant/:slug" element={<AdmissionAssistant />} />
        {/* Public school website, path-based (works before a domain is connected) */}
        <Route path="/s/:subdomain/*" element={<PublicSiteRoutes />} />
        <Route path="/request-demo" element={<RequestDemo />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/refund" element={<RefundPage />} />
        <Route path="/delete-account" element={<DeleteAccountPage />} />
        {/* Self-service signup and the landing pages for the links sent by
            the confirmation / password-reset emails. All unauthenticated. */}
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/reset-password" element={<AuthResetPassword />} />
        <Route path="/verify/admit/:token" element={<VerifyAdmitCard />} />
        <Route path="/verify/:token" element={<VerifyIdCard />} />

        {/* Principal "Today" screen (also shown at the top of the ADMIN dashboard) */}
        <Route path="/today" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <TodayPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Protected Dashboard Routes */}
        <Route path="/" element={
          <HomeRoute>
            <ProtectedRoute>
              <DashboardLayout>
                <DashboardRouter />
              </DashboardLayout>
            </ProtectedRoute>
          </HomeRoute>
        } />
        
        <Route path="/teacher" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <TeacherDashboard />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        
        {/* B037: guardians have no student list; they are sent home instead of a 403 page. */}
        <Route path="/students" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'MANAGEMENT', 'TRANSPORT_OFFICER', 'STUDENT']}>
            <DashboardLayout>
              <StudentList />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/communication/campaigns" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <CampaignsPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/admissions/enquiries" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <EnquiriesPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        {/* T4: admissions follow-up tasks for any staff owner (the daily digest links here). */}
        <Route path="/admissions/tasks" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'MANAGEMENT', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER']}>
            <DashboardLayout>
              <MyCrmTasksPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* T5: recycle bin (restore within 30 days, permanent delete) */}
        <Route path="/settings/trash" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <TrashPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/settings/properties" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <PropertiesSettings />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/settings/custom-fields" element={<CustomFieldsRedirect />} />

        <Route path="/grading" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <GradingScales />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/promotion" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Promotion />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/exams/timetable" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN']}>
            <DashboardLayout>
              <ExamTimetableRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/results/merit-list" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <MeritList />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/results/class-performance" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <ClassPerformance />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/results/transcript" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN']}>
            <DashboardLayout>
              <TranscriptPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/staff-attendance" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <StaffAttendancePage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/staff-attendance/me" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT']}>
            <DashboardLayout>
              <MyStaffAttendance />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/subject-attendance" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN']}>
            <DashboardLayout>
              <SubjectAttendancePage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/qr/kiosk" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <QrKioskPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/qr/codes" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <QrCodesPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/qr/me" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT', 'STUDENT']}>
            <DashboardLayout>
              <MyQrCode />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/inventory" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']}>
            <DashboardLayout>
              <InventoryHub />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/analytics" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT', 'TEACHER']}>
            <DashboardLayout>
              <AnalyticsHub />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/analytics/schedules" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']}>
            <DashboardLayout>
              <ScheduledReports />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/onboarding/setup" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <SetupWizard />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Day 1: type → ready template → first student → attendance / fee */}
        <Route path="/onboarding/quick-start" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <QuickStart />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/developer" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <DeveloperSettings />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/data-export" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <DataExport />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/usage" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <UsageReport />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/support" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'GUARDIAN', 'MANAGEMENT']}>
            <DashboardLayout>
              <SupportTickets />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/help" element={
          <ProtectedRoute>
            <DashboardLayout>
              <HelpCenter />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/help/whats-new" element={
          <ProtectedRoute>
            <DashboardLayout>
              <WhatsNew />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/support" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <PlatformSupportConsole />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/usage" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <PlatformUsageReport />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Demo payment checkout (only reachable when a gateway runs in demo mode) */}
        <Route path="/fees/demo-checkout" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'GUARDIAN', 'STUDENT']}>
            <DashboardLayout>
              <DemoCheckout />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Student profile — mirrors GET /students/:id READ_ROLES */}
        <Route path="/students/:id" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN']}>
            <DashboardLayout>
              <StudentProfile />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/mediums" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Medium />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/streams" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Stream />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/shifts" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Shift />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/semesters" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Semester />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/subjects" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Subjects />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/classes" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Classes />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/sections" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Sections />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/assign-class-teacher" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <AssignClassTeacher />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/assign-student-class" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <AssignStudentClass />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/students/categories" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <StudentsCategory />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/students/admission" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <StudentsAdmission />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/students/online-registrations" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <OnlineRegistrations />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/teacher/add" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <AddNewTeacher />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/teacher/details" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <TeacherDetails />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/parents" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <ParentsList />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/staff/roles" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <StaffRoles />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/staff" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <StaffList />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Track E: staff/teacher record. Staff roles may open their own; others need staff view (server enforces, 403 screen). */}
        <Route path="/staff/:userId" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT']}>
            <DashboardLayout>
              <StaffRecord />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/fees/types" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <InvoiceList initialTab="categories" />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/fees/assign-classes" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <AssignFeesClasses />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* P2: collect-fee counter */}
        <Route path="/fees/collect" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']}>
            <DashboardLayout>
              <CollectFeePage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* P4: Fees → Dues / Reports / Dues restrictions */}
        <Route path="/fees/dues" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT']}>
            <DashboardLayout>
              <DuesPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        {/* P2b: dues restrictions moved into Settings → Fees; the old link still works. */}
        <Route path="/fees/dues/settings" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <Navigate to="/settings?tab=fees&section=dues" replace />
          </ProtectedRoute>
        } />
        <Route path="/fees/reports" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT']}>
            <DashboardLayout>
              <FeeReportsPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/fees/transactions" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']}>
            <DashboardLayout>
              <FeesTransactionLogs />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/custom-notifications" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <CustomNotifications />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/web/sliders" element={<Navigate to="/website-builder?tab=pages" replace />} />

        <Route path="/web/gallery/photos" element={<Navigate to="/website-builder?tab=content" replace />} />

        <Route path="/web/gallery/videos" element={<Navigate to="/website-builder?tab=media" replace />} />

        <Route path="/web/programs" element={<Navigate to="/website-builder?tab=pages" replace />} />

        <Route path="/web/faqs" element={<Navigate to="/website-builder?tab=pages" replace />} />

        <Route path="/system-update" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <SystemUpdate />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/timetable/create" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <CreateTimetable />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/timetable/class" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <ClassTimetable />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/timetable/teacher" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <TeacherTimetable />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Staff attendance lives at /staff-attendance; keep the old path working. */}
        <Route path="/attendance/staff" element={<Navigate to="/staff-attendance" replace />} />

        <Route path="/attendance/monthly" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <AttendanceMonthly />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/attendance/report" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <AttendanceReport />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/students/assign-roll-no" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <AssignRollNo />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/students/generate-result" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <GenerateResult />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/students/reset-password" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <ResetPassword />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/students/bulk-data" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <AddBulkData />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/fees" element={
          <ProtectedRoute>
            <DashboardLayout>
              <FeesRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/attendance" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTANT', 'STUDENT', 'GUARDIAN']}>
            <DashboardLayout>
              <AttendanceEntry />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/results" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN']}>
            <DashboardLayout>
              <ResultsRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Exam module — role sets mirror backend exams.routes.ts */}
        <Route path="/exams" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <ManageExam />
            </DashboardLayout>
          </ProtectedRoute>
        } />


        <Route path="/exams/result" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <ExamResult />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Admit cards + seat plans — role sets mirror backend admitCard.routes.ts */}
        <Route path="/exams/admit-cards" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <AdmitCards />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/exams/seat-plan" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <SeatPlan />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Grade bands now live in the grading module; keep the old path working. */}
        <Route path="/exams/grades" element={<Navigate to="/grading" replace />} />

        <Route path="/id-cards/builder" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <IdCardTemplateBuilder />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/id-cards/designer" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <IdCardDesigner />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/id-cards/generate" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <IdCardGenerate />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/id-cards/mine" element={
          <ProtectedRoute>
            <DashboardLayout>
              <MyIdCard />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/timetables" element={
          <ProtectedRoute>
            <DashboardLayout>
              <TimetableGrid />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/holidays" element={
          <ProtectedRoute>
            <DashboardLayout>
              <ManageHoliday />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/events" element={
          <ProtectedRoute>
            <DashboardLayout>
              <Events />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/academics/session-years" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <SessionYears />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/lectures" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN']}>
            <DashboardLayout>
              <LectureRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/notices" element={
          <ProtectedRoute>
            <DashboardLayout>
              <NoticeBoard />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/library" element={
          <ProtectedRoute>
            <DashboardLayout>
              <LibraryRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/transport" element={
          <ProtectedRoute>
            <DashboardLayout>
              <TransportRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/hr" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'ACCOUNTANT']}>
            <DashboardLayout>
              <HrPayrollManagement />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Old combined /leave route, kept as a redirect for any existing bookmarks/links */}
        <Route path="/leave" element={<Navigate to="/leave/requests" replace />} />

        <Route path="/leave/settings" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <LeaveSettings />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/leave/report" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <LeaveReport />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/leave/requests" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT']}>
            <DashboardLayout>
              <LeaveRequestRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/leave/student" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'STUDENT']}>
            <DashboardLayout>
              <StudentLeaveRoute />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/ai-insights" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <AiInsights />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/ai" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT']}>
            <DashboardLayout>
              <AiHub />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/ai/review" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <AiDrafts />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* ai-fee-recovery: one SMS per family with overdue fees, staff approve and send */}
        <Route path="/ai/fee-recovery" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']}>
            <DashboardLayout>
              <FeeRecoveryPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/ai/knowledge" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <KnowledgeBase />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Track H: AI provider/model per task, caps, usage and cost */}
        <Route path="/ai/settings" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <AiSettingsPage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/ai/usage" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <AiUsagePage />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/ai/assistant" element={
          <ProtectedRoute allowedRoles={['GUARDIAN']}>
            <DashboardLayout>
              <GuardianChat />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Teachers get a blog-only view (drafts; admins publish) */}
        <Route path="/website-builder" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER']}>
            <DashboardLayout>
              <WebsiteBuilder />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Full-screen drag-and-drop page editor (no dashboard chrome) */}
        <Route path="/website-builder/pages/:id" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <SitePageEditor />
          </ProtectedRoute>
        } />
        
        <Route path="/reports" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'ACCOUNTANT', 'MANAGEMENT']}>
            <DashboardLayout>
              <Reports />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/messages" element={
          <ProtectedRoute>
            <DashboardLayout>
              <Messages />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/institutions" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <AdminDashboard />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/support-access" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <SupportAccessPortal />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/billing" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <SubscriptionBillingPortal />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/billing" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <BillingHome />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* P1 platform billing: demo checkout, SMS/email pay links, print view, disabled screen */}
        <Route path="/billing/demo-checkout" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <PlatformDemoCheckout />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/billing/pay/:token" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <PayLinkRedirect />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/billing/invoices/:id/print" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <InvoicePrintView />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/super-admin/billing/invoices/:id/print" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <InvoicePrintView admin />
            </DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/account-disabled" element={
          <ProtectedRoute>
            <AccountDisabled />
          </ProtectedRoute>
        } />

        <Route path="/billing/checkout-result" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <CheckoutResult />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/billing/receipt/:paymentId" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout>
              <PaymentReceipt />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* /super-admin/billing is already in ProtectedRoute's
            allowedSuperAdminPaths allow-list above, and that check uses
            startsWith — so /super-admin/billing/receipt/:paymentId is
            already covered without any change to that array. */}
        <Route path="/super-admin/billing/receipt/:paymentId" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <PaymentReceipt />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/audit-logs" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <AuditLogsPortal />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* school-groups: super admin manages groups; members (staff) see the numbers-only dashboard */}
        <Route path="/super-admin/school-groups" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout><SchoolGroupsPortal /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/school-groups" element={
          <ProtectedRoute allowedRoles={['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT']}>
            <DashboardLayout><GroupDashboardPage /></DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/system-health" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <SystemHealthPortal />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/email" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <EmailDeliveryPortal />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/applications" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <InstitutionApplications />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/authorized-emails" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <AuthorizedEmails />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/super-admin/leads" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout>
              <Leads />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/users" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <Users />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="/settings" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'GUARDIAN']}>
            <DashboardLayout>
              <Settings />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Design system reference (sample content only) — not in the sidebar */}
        <Route path="/design-system" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <DashboardLayout>
              <DesignSystem />
            </DashboardLayout>
          </ProtectedRoute>
        } />

        {/* P5 SMS credits — school ADMIN + super-admin */}
        <Route path="/sms" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout><SmsCreditsPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/sms/demo-checkout" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout><SmsDemoCheckout /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/sms/receipt/:id" element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <DashboardLayout><SmsReceipt /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/super-admin/sms" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout><SuperAdminSmsPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/super-admin/sms/receipt/:id" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
            <DashboardLayout><SmsReceipt admin /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* T8 general ledger — accounts, expenses, cash book, income vs expense */}
        <Route path="/ledger" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']}>
            <DashboardLayout><LedgerPage /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* T1 donations — every route redirects to the dashboard while the module is off */}
        <Route path="/donations" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']} module="islamic.donations">
            <DashboardLayout><DonationsPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/donations/receipt/:id" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']} module="islamic.donations">
            <DashboardLayout><DonationReceipt /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/donations/mine" element={
          <ProtectedRoute module="islamic.donations">
            <DashboardLayout><MyDonations /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/donations/mine/:id/receipt" element={
          <ProtectedRoute module="islamic.donations">
            <DashboardLayout><DonationReceipt mine /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* T2 character — every route redirects to the dashboard while the module is off */}
        <Route path="/character" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'TEACHER']} module="islamic.character">
            <DashboardLayout><CharacterPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/character/mine" element={
          <ProtectedRoute allowedRoles={['STUDENT', 'GUARDIAN']} module="islamic.character">
            <DashboardLayout><MyCharacter /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* T15 hifz — every route redirects to the dashboard while the module is off */}
        <Route path="/hifz" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'TEACHER']} module="islamic.hifz">
            <DashboardLayout><HifzPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/hifz/mine" element={
          <ProtectedRoute allowedRoles={['STUDENT', 'GUARDIAN']} module="islamic.hifz">
            <DashboardLayout><MyHifz /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* Coaching mode — every route redirects to the dashboard while the module is off */}
        <Route path="/coaching" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT', 'TEACHER']} module="coaching">
            <DashboardLayout><CoachingBatches /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/coaching/batches/:id" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT', 'TEACHER']} module="coaching">
            <DashboardLayout><CoachingBatchDetail /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/coaching/tutor-pay" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT']} module="coaching">
            <DashboardLayout><CoachingTutorPay /></DashboardLayout>
          </ProtectedRoute>
        } />
        {/* Tutor sessions & payouts (module tutor_payouts, off by default; lives inside coaching) */}
        <Route path="/coaching/sessions" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT', 'TEACHER']} module="tutor_payouts">
            <DashboardLayout><TutorSessionsPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/coaching/payouts" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT']} module="tutor_payouts">
            <DashboardLayout><TutorPayoutsPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/coaching/my-payouts" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT', 'TEACHER']} module="tutor_payouts">
            <DashboardLayout><MyPayoutsPage /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* report-builder: custom reports (module report_builder, on by default) */}
        <Route path="/reports/builder" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT']} module="report_builder">
            <DashboardLayout><ReportBuilderPage /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* class-discussions: a feed per class (module class_discussions, on by default) */}
        <Route path="/class-discussions" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN']} module="class_discussions">
            <DashboardLayout><ClassFeedPage /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* T9 parent-teacher appointments — redirects to the dashboard while the module is off */}
        <Route path="/appointments" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'TEACHER', 'GUARDIAN', 'STUDENT']} module="appointments">
            <DashboardLayout><AppointmentsPage /></DashboardLayout>
          </ProtectedRoute>
        } />

        {/* T3 family profile */}
        <Route path="/families" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT']}>
            <DashboardLayout><FamiliesList /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/families/:id" element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT', 'TEACHER', 'GUARDIAN']}>
            <DashboardLayout><FamilyPage /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/family/mine" element={
          <ProtectedRoute allowedRoles={['GUARDIAN']}>
            <DashboardLayout><MyFamily /></DashboardLayout>
          </ProtectedRoute>
        } />
        <Route path="/family/pay/demo" element={
          <ProtectedRoute allowedRoles={['GUARDIAN']}>
            <DashboardLayout><FamilyDemoCheckout /></DashboardLayout>
          </ProtectedRoute>
        } />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AnimatePresence>
    </React.Suspense>
  );
};

export default App;
