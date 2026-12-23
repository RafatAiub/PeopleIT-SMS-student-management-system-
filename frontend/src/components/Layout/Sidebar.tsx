import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard, BookOpen,
  MessageSquare, ChevronLeft, ChevronRight, ChevronDown,
  LogOut, Receipt, ShieldCheck, Library, Briefcase, X, Search,
  Building2, CreditCard, LifeBuoy, GraduationCap, Presentation, CalendarClock, CalendarHeart, CalendarRange, PartyPopper,
  FileSignature, UsersRound, UserCog, ClipboardCheck, FileBarChart, BellRing, Megaphone, GalleryHorizontal, Images, Globe,
  Settings, CloudDownload, HandHeart, Star, BookMarked, BookOpenCheck, Handshake, Sun,
  Lock, Sparkles, Layers, Network,
} from 'lucide-react';
import { LogoMark } from '../common/LogoMark';
import { useAuthStore, User } from '@/store/authStore';
import { useUiStore } from '@/store/uiStore';
import { useAuth } from '@/hooks/useAuth';
import { useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { Avatar } from '@/components/ui/Display';
import { useModules } from '@/hooks/useModules';
import { filterNavEntries } from '@/lib/modules';
import { applyNavPermissions, type MyPermissions } from '@/lib/permissions';
import { useMyPermissions } from '@/hooks/usePermissions';
import { useManualPendingCount } from '@/hooks/usePlatformBilling';
import { useEntitlements } from '@/components/saas/saas.api';
import { planFeatureForPath } from '@/components/saas/PlanRouteGate';
import { useMyGroups } from '@/pages/school-groups/schoolGroups.api'; // school-groups

type Role = User['role'];

/** A directly-clickable route — either a top-level entry on its own
 *  (Dashboard, Parents, …) or one row inside an expandable category
 *  (Academics > Students, Finance > Reports, …). */
interface NavLeaf {
  to: string;
  label: string;
  /** Roles allowed to see this item. Omit to allow every role. */
  roles?: Role[];
  /** T0 module switch key (lib/modules.ts) — hidden while that module is off. */
  module?: string;
}

/** A top-level entry that is just a link — no children to expand. */
interface NavLinkEntry extends NavLeaf {
  kind: 'link';
  icon: React.ReactNode;
}

/** A top-level entry that expands/collapses to reveal its children —
 *  mirrors the eSchool-style accordion sidebar (icon + label + chevron,
 *  dot-bulleted sub-items indented underneath). */
interface NavCategoryEntry {
  kind: 'category';
  /** Hides the whole category while this module is off. */
  module?: string;
  label: string;
  icon: React.ReactNode;
  children: NavLeaf[];
}

type NavEntry = NavLinkEntry | NavCategoryEntry;

// Role Permission Access Matrix — mirrors the route guards in App.tsx /
// backend *.routes.ts requireRole() calls, so the sidebar never advertises
// a link a role would be redirected away from.
// Super Admin is scoped to tenant/platform management (Institutions, Branches &
// Classes, User Accounts, Audit Logs); it deliberately does NOT see day-to-day
// school-operations resources (Students, Attendance, Exam Marks, Invoices,
// Library, Transport, HR, Notices, Messages) — those are Admin's domain.
// P1b: bKash/Nagad TrxIDs waiting for a SUPER_ADMIN — shown with a count badge.
const PENDING_VERIFICATIONS_LINK = '/super-admin/billing?tab=verifications';

const SUPER_ADMIN_NAV_ENTRIES: NavEntry[] = [
  { kind: 'link', to: '/', icon: <LayoutDashboard className="w-4.5 h-4.5" />, label: 'Overview' },
  {
    kind: 'category',
    label: 'Platform Control',
    icon: <Building2 className="w-4.5 h-4.5" />,
    children: [
      { to: '/super-admin/institutions', label: 'Institutions' },
      { to: '/super-admin/applications', label: 'Applications' },
      { to: '/super-admin/authorized-emails', label: 'Authorized Emails' },
      { to: '/super-admin/leads', label: 'Leads' },
      { to: '/users', label: 'Users' },
      { to: '/super-admin/billing', label: 'Billing' },
      { to: '/super-admin/school-groups', label: 'School groups' }, // school-groups
      { to: PENDING_VERIFICATIONS_LINK, label: 'Pending verifications' }, // P1b
    ],
  },
  {
    kind: 'category',
    label: 'Support & Ops',
    icon: <LifeBuoy className="w-4.5 h-4.5" />,
    children: [
      { to: '/super-admin/support-access', label: 'Support Access' },
      { to: '/super-admin/audit-logs', label: 'Audit Logs' },
      { to: '/super-admin/system-health', label: 'System Health' },
      { to: '/super-admin/email', label: 'Email Delivery' },
      { to: '/super-admin/sms', label: 'SMS & Credits' },
      { to: '/super-admin/support', label: 'Support Tickets' },
      { to: '/super-admin/usage', label: 'Usage & Costs' },
    ],
  },
];

// 2026-12-20 gap review: grouped by daily job, most-used first. Every page is
// still reachable; duplicates (ID cards ×3, timetable ×2, website ×3) removed.
const NAV_ENTRIES: NavEntry[] = [
  { kind: 'link', to: '/', icon: <LayoutDashboard className="w-4.5 h-4.5" />, label: 'Dashboard' },
  { kind: 'link', to: '/today', icon: <Sun className="w-4.5 h-4.5" />, label: 'Today', roles: ['ADMIN'] },
  {
    kind: 'category',
    label: 'Attendance',
    icon: <ClipboardCheck className="w-4.5 h-4.5" />,
    children: [
      // Daily class attendance: Admin Full, Teacher R/W, Accountant Read, Student/Guardian Own Only
      { to: '/attendance', label: 'Student Attendance', roles: ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'STUDENT', 'GUARDIAN'] },
      { to: '/subject-attendance', label: 'Subject Attendance', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] },
      { to: '/staff-attendance', label: 'Staff Attendance', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/staff-attendance/me', label: 'My Attendance', roles: ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] },
      { to: '/attendance/monthly', label: 'Monthly Wise', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/attendance/report', label: 'Attendance Report', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/qr/kiosk', label: 'QR Check-in', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/qr/codes', label: 'Check-in QR Codes', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    kind: 'category',
    label: 'Students',
    icon: <GraduationCap className="w-4.5 h-4.5" />,
    children: [
      // Student Profiles: Admin Full, Teacher R/W, Accountant/Librarian Read, Student Own Only.
      // (STUDENT role sees "My Profile" via getPageLabel's isStudentProfile special-case.)
      { to: '/students', label: 'Student Details', roles: ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'STUDENT'] },
      { to: '/students/admission', label: 'Students Admission', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/students/bulk-data', label: 'Import students', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/admissions/enquiries', label: 'Admission Enquiries', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // T4: follow-up tasks from the admissions CRM (any staff member can own one).
      { to: '/admissions/tasks', label: 'My Admission Tasks', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'MANAGEMENT', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER'] },
      { to: '/students/online-registrations', label: 'Online Registrations', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // T3: one page per household — siblings, guardians, combined fees, notes.
      { to: '/families', label: 'Families', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT'] },
      { to: '/students/assign-roll-no', label: 'Assign Roll No.', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/academics/assign-student-class', label: 'Assign New Student Class', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/promotion', label: 'Promote Student', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // Student Leave: Admin reviews/acts on student requests, Student self-service (apply/track/cancel own) — Guardian excluded
      { to: '/leave/student', label: 'Student Leave', roles: ['ADMIN', 'STUDENT'] },
      { to: '/students/categories', label: 'Students Category', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/students/reset-password', label: 'Students Reset Password', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    // Coaching mode (gap review B): whole category hidden while the module is off.
    kind: 'category',
    label: 'Coaching',
    module: 'coaching',
    icon: <Layers className="w-4.5 h-4.5" />,
    children: [
      { to: '/coaching', label: 'Batches', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT', 'TEACHER'] },
      { to: '/coaching/tutor-pay', label: 'Tutor pay', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT'] },
      { to: '/coaching/sessions', label: 'Tutor sessions', module: 'tutor_payouts', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT', 'TEACHER'] },
      { to: '/coaching/payouts', label: 'Tutor payouts', module: 'tutor_payouts', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT'] },
      { to: '/coaching/my-payouts', label: 'My payouts', module: 'tutor_payouts', roles: ['TEACHER', 'MANAGEMENT'] },
    ],
  },
  { kind: 'link', to: '/parents', icon: <UsersRound className="w-4.5 h-4.5" />, label: 'Parents', roles: ['SUPER_ADMIN', 'ADMIN'] },
  // T3: guardian portal — all my children, fees, "Pay all".
  { kind: 'link', to: '/family/mine', icon: <UsersRound className="w-4.5 h-4.5" />, label: 'My family', roles: ['GUARDIAN'] },
  {
    kind: 'category',
    label: 'Fees',
    icon: <Receipt className="w-4.5 h-4.5" />,
    children: [
      { to: '/fees/collect', label: 'Collect fee', roles: ['ADMIN', 'ACCOUNTANT'] }, // P2 counter
      // Invoices & Payments: Admin Full, Accountant R/W, Student/Guardian Pay Own Only
      // B018: the page lists unpaid invoices too, so not "Fees Paid".
      { to: '/fees', label: 'Invoices & payments', roles: ['ADMIN', 'ACCOUNTANT'] },
      { to: '/fees', label: 'My Fees', roles: ['STUDENT', 'GUARDIAN'] },
      // P4: paid/unpaid grid, defaulters + reminders, restricted students; fee reports with export
      { to: '/fees/dues', label: 'Dues', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT'] },
      { to: '/fees/reports', label: 'Fee Reports', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT'] },
      { to: '/fees/transactions', label: 'Fees Transactions Logs', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      // Fees Type = the fee-category tab of the Fees & Billing page (same data, no duplicate screen)
      { to: '/fees/types', label: 'Fees Type', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/fees/assign-classes', label: 'Assign Fees Classes', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    // T8: general ledger — every school, ADMIN / ACCOUNTANT.
    kind: 'category',
    label: 'Accounts',
    icon: <BookOpenCheck className="w-4.5 h-4.5" />,
    children: [
      { to: '/ledger', label: 'Ledger overview', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      { to: '/ledger?tab=expenses', label: 'Expenses', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      { to: '/ledger?tab=reports', label: 'Cash book & reports', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
    ],
  },
  {
    // T1: whole category hidden while the school has Donations switched off.
    kind: 'category',
    label: 'Donations',
    module: 'islamic.donations',
    icon: <HandHeart className="w-4.5 h-4.5" />,
    children: [
      { to: '/donations', label: 'Donations & Zakat', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      { to: '/donations?tab=pledges', label: 'Monthly pledges', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      { to: '/donations/mine', label: 'My donations', roles: ['GUARDIAN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] },
    ],
  },
  {
    kind: 'category',
    label: 'Exam',
    icon: <FileSignature className="w-4.5 h-4.5" />,
    children: [
      // Exam Marks & Grades: Admin Full, Teacher R/W, Student/Guardian Own Only (published exams)
      { to: '/results', label: 'Exam Marks', roles: ['ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] },
      { to: '/exams/result', label: 'Exam Result', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/students/generate-result', label: 'Generate Result', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/results/merit-list', label: 'Merit List', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/results/class-performance', label: 'Class Performance', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/results/transcript', label: 'Transcript & Progress', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] },
      // Admins manage the timetable; teachers, students and guardians read it.
      { to: '/exams/timetable', label: 'Exam Timetable', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] },
      { to: '/exams/admit-cards', label: 'Admit cards', module: 'admit_cards', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/exams/seat-plan', label: 'Seat plan', module: 'admit_cards', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/exams', label: 'Create Exam', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // Grade bands: the default grading scale drives every grade in the app.
      { to: '/grading', label: 'Exam Grade', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    kind: 'category',
    label: 'Academics',
    icon: <BookOpen className="w-4.5 h-4.5" />,
    children: [
      // Set-up order: class first, then its sections, subjects and the year.
      { to: '/academics/classes', label: 'Class', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/academics/sections', label: 'Section', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/academics/subjects', label: 'Subject', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/academics/session-years', label: 'Session Year', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/academics/assign-class-teacher', label: 'Assign Class Teacher', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/timetable/class', label: 'Class Timetable', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/timetable/teacher', label: 'Teacher Timetable', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/timetable/create', label: 'Create Timetable', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // Everyone else reads the class routine here.
      { to: '/timetables', label: 'Timetable', roles: ['ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT', 'STUDENT', 'GUARDIAN'] },
      // Lecture Materials: Admin Full, Teacher R/W (own uploads), Student/Guardian Read-only (own class/section)
      { to: '/lectures', label: 'Lecture Materials', roles: ['ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN'] },
      // Rarely needed in Bangladesh schools — kept last.
      { to: '/academics/mediums', label: 'Medium', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/academics/streams', label: 'Stream', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/academics/shifts', label: 'Shifts', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/academics/semesters', label: 'Semester', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    // T2: whole category hidden while the school has Character switched off.
    kind: 'category',
    label: 'Character',
    module: 'islamic.character',
    icon: <Star className="w-4.5 h-4.5" />,
    children: [
      { to: '/character', label: 'Character (Akhlaq)', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'TEACHER'] },
      { to: '/character?tab=awards', label: 'Badges & points', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'TEACHER'] },
      { to: '/character/mine', label: 'My character', roles: ['STUDENT', 'GUARDIAN'] },
    ],
  },
  {
    // T15: whole category hidden while the school has the Hifz tracker switched off.
    kind: 'category',
    label: 'Hifz',
    module: 'islamic.hifz',
    icon: <BookMarked className="w-4.5 h-4.5" />,
    children: [
      { to: '/hifz', label: 'Hifz tracker', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'TEACHER'] },
      { to: '/hifz/mine', label: 'My Hifz', roles: ['STUDENT', 'GUARDIAN'] },
    ],
  },
  {
    kind: 'category',
    label: 'Staff & HR',
    icon: <UserCog className="w-4.5 h-4.5" />,
    children: [
      { to: '/staff', label: 'Staff', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/teacher/details', label: 'Teacher Details', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/teacher/add', label: 'Add New Teacher', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // HR & Payroll: Admin Full, Accountant Read
      { to: '/hr', label: 'HR & Payroll', roles: ['ADMIN', 'ACCOUNTANT'] },
      // Leave Request: Admin reviews/acts on all staff requests, everyone else self-service (apply/track/cancel own)
      { to: '/leave/requests', label: 'Leave Request', roles: ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] },
      // Leave Report: monthly usage-vs-allowance view for one staff member, Admin only
      { to: '/leave/report', label: 'Leave Report', roles: ['ADMIN'] },
      // Leave Settings (leave types): Admin only
      { to: '/leave/settings', label: 'Leave Settings', roles: ['ADMIN'] },
      { to: '/staff/roles', label: 'Staff designations', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    kind: 'category',
    label: 'Communication',
    icon: <MessageSquare className="w-4.5 h-4.5" />,
    children: [
      // Announcement = Notices: Admin Full, Teacher R/W, everyone else Read (Super Admin excluded)
      { to: '/notices', label: 'Announcement', roles: ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'GUARDIAN'] },
      // Messages: Admin Full, everyone else Own conversations only (Super Admin excluded)
      { to: '/messages', label: 'Messages', roles: ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'GUARDIAN'] },
      // class-discussions: a feed per class (teachers of the class + admins post; students and parents read and comment)
      { to: '/class-discussions', label: 'Class discussions', module: 'class_discussions', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/class-discussions', label: 'My class', module: 'class_discussions', roles: ['STUDENT', 'GUARDIAN'] },
      // Bulk SMS/email/in-app campaigns + message groups (teachers: own sections only, enforced by API)
      { to: '/communication/campaigns', label: 'Campaigns', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/custom-notifications', label: 'Custom Notifications', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // P5: prepaid SMS wallet, packs, SMS log, sender ID
      { to: '/sms', label: 'SMS Credits', roles: ['ADMIN'] },
      // T9: hidden while the school has Appointments switched off.
      { to: '/appointments', label: 'Parent–teacher meetings', module: 'appointments', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'TEACHER', 'GUARDIAN', 'STUDENT'] },
      { to: '/appointments?tab=availability', label: 'My availability', module: 'appointments', roles: ['TEACHER'] },
      { to: '/appointments?tab=ptm', label: 'PTM days', module: 'appointments', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT'] },
      // Events: Admin creates/edits/deletes, everyone else sees the events addressed to their role
      { to: '/events', label: 'Events' },
      // Holiday List: Admin manages (create/edit/delete, weekly off days, govt sync), everyone else views read-only
      { to: '/holidays', label: 'Holiday List' },
      // AI school assistant for guardians (answers from records; open questions go to staff review)
      { to: '/ai/assistant', label: 'School Assistant', roles: ['GUARDIAN'] },
      { to: '/support', label: 'Support', roles: ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'GUARDIAN', 'MANAGEMENT'] },
    ],
  },
  {
    kind: 'category',
    label: 'Reports',
    icon: <FileBarChart className="w-4.5 h-4.5" />,
    children: [
      { to: '/reports', label: 'Reports', roles: ['ADMIN', 'ACCOUNTANT', 'MANAGEMENT'] },
      // Analytics hub: tabs filtered by role; teachers limited to their own sections by the API
      { to: '/analytics', label: 'Analytics', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGEMENT', 'TEACHER'] },
      { to: '/analytics/schedules', label: 'Scheduled Reports', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      // report-builder: custom reports (module report_builder; other staff once an admin ticks the boxes)
      { to: '/reports/builder', label: 'Report builder', module: 'report_builder', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      { to: '/data-export', label: 'Data Export', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/usage', label: 'Usage & Costs', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    kind: 'category',
    label: 'AI',
    icon: <Sparkles className="w-4.5 h-4.5" />,
    children: [
      { to: '/ai', label: 'AI Assistant', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] },
      { to: '/ai-insights', label: 'AI Insights', roles: ['ADMIN', 'TEACHER'] },
      { to: '/ai/review', label: 'AI Review Queue', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/ai/fee-recovery', label: 'Fee recovery', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
      { to: '/ai/knowledge', label: 'Knowledge Base', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/ai/settings', label: 'AI Settings', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/ai/usage', label: 'AI Usage', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    // One home for the public website: the builder holds sliders, pages, FAQ and settings.
    kind: 'category',
    label: 'Website',
    icon: <Globe className="w-4.5 h-4.5" />,
    children: [
      // Admins: full builder. Teachers: school news (blog drafts only).
      { to: '/website-builder', label: 'Website Builder', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'] },
      { to: '/website-builder?tab=content', label: 'Photos', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/website-builder?tab=media', label: 'Videos', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // Contact form submissions from the public website
      { to: '/website-builder?tab=forms', label: 'Contact Us', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  {
    kind: 'category',
    label: 'Facilities',
    icon: <Library className="w-4.5 h-4.5" />,
    children: [
      // Library: Admin Full, Librarian Full, Student/Guardian Own Issues
      { to: '/library', label: 'Library', roles: ['ADMIN', 'LIBRARIAN', 'STUDENT', 'GUARDIAN'] },
      // Transport: Admin Full, Transport Officer Full, Student/Guardian Own Only
      { to: '/transport', label: 'Transport', roles: ['ADMIN', 'TRANSPORT_OFFICER', 'STUDENT', 'GUARDIAN'] },
      // Inventory & assets: SA/A manage, Accountant read-only (enforced by API)
      { to: '/inventory', label: 'Inventory & Assets', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT'] },
    ],
  },
  {
    kind: 'category',
    label: 'ID Cards',
    icon: <CreditCard className="w-4.5 h-4.5" />,
    children: [
      { to: '/id-cards/builder', label: 'ID Card Builder', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/id-cards/generate', label: 'Generate ID Cards', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // Self-service "my card" view: Student + staff-like roles (matches /id-cards/me's server-side role scoping)
      { to: '/id-cards/mine', label: 'My ID Card', roles: ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'MANAGEMENT'] },
      { to: '/qr/me', label: 'My Check-in QR', roles: ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'MANAGEMENT'] },
    ],
  },
  {
    kind: 'category',
    label: 'Administration',
    icon: <ShieldCheck className="w-4.5 h-4.5" />,
    children: [
      { to: '/onboarding/setup', label: 'Setup Wizard', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // Platform subscription billing (SSLCommerz) — Admin only, distinct from the school's own student fees.
      { to: '/billing', label: 'Billing', roles: ['ADMIN'] }, // B055: same as the page title
      // User Accounts: backend (user.routes.ts) only permits SUPER_ADMIN/ADMIN.
      { to: '/users', label: 'Users', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // T6: who can do what (role grids, custom roles) and branch limits.
      { to: '/settings?tab=permissions', label: 'Roles & permissions', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // T17: custom properties of every object (was Custom Fields).
      { to: '/settings/properties', label: 'Properties', roles: ['SUPER_ADMIN', 'ADMIN'] },
      // T5: deleted records for 30 days — restore or delete permanently.
      { to: '/settings/trash', label: 'Trash', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/developer', label: 'API & Webhooks', roles: ['SUPER_ADMIN', 'ADMIN'] },
      { to: '/system-update', label: 'System Update', roles: ['SUPER_ADMIN', 'ADMIN'] },
    ],
  },
  // Branches & Classes, profile, security: Super Admin/Admin Full, everyone else Read
  { kind: 'link', to: '/settings', icon: <Settings className="w-4.5 h-4.5" />, label: 'System Settings', roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'STUDENT', 'GUARDIAN'] },
];

// Not a sidebar entry (reached via role-based redirect, not a direct nav
// link) but still needs a header page title.
const EXTRA_ROUTE_LABELS: Record<string, string> = {
  '/teacher': 'Teacher Dashboard',
  '/design-system': 'Design system',
};

const roleCanSee = (roles: Role[] | undefined, role: Role | undefined): boolean =>
  !roles || (!!role && roles.includes(role));

/** Single source of truth for "what page is this" — reused by Header so the
 *  page title always matches the sidebar's own label for the same route,
 *  without duplicating the nav copy in two places. */
export const getPageLabel = (pathname: string, role?: Role): string => {
  const entries = role === 'SUPER_ADMIN' ? SUPER_ADMIN_NAV_ENTRIES : NAV_ENTRIES;
  // B018: the same path can carry a different label per role (e.g. /fees).
  const forRole = (roles?: readonly string[]) => !roles || !role || roles.includes(role);
  for (const entry of entries) {
    if (entry.kind === 'link') {
      if (entry.to === pathname && forRole(entry.roles)) return entry.label;
    } else {
      const match = entry.children.find((item) => item.to === pathname && forRole(item.roles));
      if (match) return match.label;
    }
  }
  if (EXTRA_ROUTE_LABELS[pathname]) return EXTRA_ROUTE_LABELS[pathname];
  // B038: record pages under a list (e.g. /families/<id>) get their own title.
  if (/^\/families\/[^/]+$/.test(pathname)) return 'Family profile';
  return 'Dashboard';
};

/** Flat, role-filtered list of every page the user can reach from the
 *  sidebar — used by the command palette so it never offers a page the
 *  sidebar (and route guards) would not. Duplicate routes are collapsed. */
export interface NavTarget { to: string; label: string; group: string }
export const getNavTargets = (role?: Role, enabledModules?: Record<string, boolean>, perms?: MyPermissions | null): NavTarget[] => {
  // T6: the role grid narrows (or, for ticked extras, widens) what is offered.
  const entries = applyNavPermissions(filterNavEntries(role === 'SUPER_ADMIN' ? SUPER_ADMIN_NAV_ENTRIES : NAV_ENTRIES, enabledModules), role, perms);
  const out: NavTarget[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry.kind === 'link') {
      if (roleCanSee(entry.roles, role) && !seen.has(entry.to)) {
        seen.add(entry.to);
        out.push({ to: entry.to, label: entry.label, group: entry.label });
      }
    } else {
      for (const c of entry.children) {
        if (!roleCanSee(c.roles, role) || seen.has(c.to)) continue;
        seen.add(c.to);
        const label = c.to === '/students' && role === 'STUDENT' ? 'My Profile' : c.label;
        out.push({ to: c.to, label, group: entry.label });
      }
    }
  }
  return out;
};

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Administrator',
  TEACHER: 'Teacher',
  ACCOUNTANT: 'Accountant',
  LIBRARIAN: 'Librarian',
  TRANSPORT_OFFICER: 'Transport Officer',
  GUARDIAN: 'Guardian',
  STUDENT: 'Student',
  MANAGEMENT: 'Management',
};

/** Small lock after a menu label whose page needs the paid plan. */
const PlanLock: React.FC<{ title: string }> = ({ title }) => (
  <Lock className="ml-auto h-3.5 w-3.5 shrink-0" style={{ color: 'var(--fg-sidebar-muted)' }} aria-label={title} />
);

export const Sidebar: React.FC<{ isMobile?: boolean }> = ({ isMobile = false }) => {
  const { sidebarCollapsed, toggleSidebar, setMobileMenuOpen } = useUiStore();
  const { user, supportSession } = useAuthStore();
  const { logout } = useAuth();
  const t = useT();
  // 2026-12-19 free plan: locked pages stay in the menu with a lock and open the upgrade page.
  const { data: ent, isEnabled: planHas } = useEntitlements();
  const isPlanLocked = (to: string) => {
    if (!ent || user?.role === 'SUPER_ADMIN') return false;
    const hit = planFeatureForPath(to);
    return !!hit && !planHas(hit.flag);
  };
  const navigate = useNavigate();
  const location = useLocation();
  const [navFilter, setNavFilter] = React.useState('');
  const [openCategory, setOpenCategory] = React.useState<string | null>(null);

  // T0: items bound to a switched-off module are dropped (empty categories too).
  const { data: modulesData } = useModules();
  // T6: items the role grid doesn't allow are hidden too (backend still enforces).
  const { data: perms } = useMyPermissions();
  const { data: pendingManual } = useManualPendingCount(user?.role === 'SUPER_ADMIN' && !supportSession);
  const pendingCount = pendingManual?.count ?? 0;
  // school-groups: "Group dashboard" only for staff who are members of a group.
  const { data: myGroups } = useMyGroups();
  const inGroup = (myGroups?.length ?? 0) > 0;
  const entries = React.useMemo(() => {
    const base = applyNavPermissions(filterNavEntries(user?.role === 'SUPER_ADMIN' ? SUPER_ADMIN_NAV_ENTRIES : NAV_ENTRIES, modulesData?.enabled), user?.role, perms);
    if (!inGroup || user?.role === 'SUPER_ADMIN') return base;
    const link: NavEntry = { kind: 'link', to: '/school-groups', icon: <Network className="w-4.5 h-4.5" />, label: 'Group dashboard' };
    return [base[0], link, ...base.slice(1)];
  }, [user?.role, modulesData?.enabled, perms, inGroup]);

  // Several entries open the same page on different tabs (e.g.
  // /website-builder?tab=pages). NavLink matches on pathname only, so a link
  // with a query string is active only on an exact path+query match, and a
  // plain link yields when the current URL belongs to one of those tab links.
  const currentUrl = location.pathname + location.search;
  const tabLinkActive = React.useMemo(
    () => entries.some((e) => (e.kind === 'link' ? [e.to] : e.children.map((c) => c.to)).some((to) => to.includes('?') && to === currentUrl)),
    [entries, currentUrl],
  );
  const isLinkActive = (to: string, routerActive: boolean) =>
    to.includes('?') ? to === currentUrl : routerActive && !tabLinkActive;

  // Keep the accordion in sync with the current route: whichever category
  // owns the active page auto-expands.
  React.useEffect(() => {
    const owns = (to: string) => entries.find((entry) => entry.kind === 'category' && entry.children.some((c) => c.to === to));
    const owner = owns(currentUrl) ?? owns(location.pathname);
    if (owner) setOpenCategory(owner.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUrl, user?.role]);

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        if (isMobile) setMobileMenuOpen(false);
        navigate('/login');
      },
    });
  };

  const handleCategoryClick = (label: string) => {
    if (sidebarCollapsed && !isMobile) {
      toggleSidebar();
      setOpenCategory(label);
      return;
    }
    setOpenCategory((prev) => (prev === label ? null : label));
  };

  const roleLabelText = user ? t(ROLE_LABEL[user.role]) : 'User';
  const { institutionLogo, institutionName } = useUiStore();
  // A bare Super Admin is on the global platform view, not scoped to any one
  // institution — only show institution branding while actively impersonating
  // one via a support session.
  const showInstitutionBranding = user?.role !== 'SUPER_ADMIN' || !!supportSession;

  const navQuery = navFilter.trim().toLowerCase();
  const collapsed = sidebarCollapsed && !isMobile;
  const showLabels = !collapsed;
  const matches = (label: string) =>
    !navQuery || label.toLowerCase().includes(navQuery) || t(label).toLowerCase().includes(navQuery);
  const activeBar = <span aria-hidden className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand-500" />;

  return (
    <aside
      aria-label="Main navigation"
      style={{ background: 'var(--bg-sidebar)' }}
      className={cn(
        'flex flex-col h-full shrink-0 border-r border-black/20 transition-[width] duration-200 ease-out',
        isMobile ? 'w-full' : collapsed ? 'w-[68px]' : 'w-64'
      )}
    >
      {/* Brand */}
      <div className={cn('flex items-center h-16 px-4 border-b border-white/8', collapsed ? 'justify-center' : 'justify-between')}>
        <div className="flex items-center gap-3 min-w-0">
          {showInstitutionBranding && institutionLogo ? (
            <div className="w-9 h-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
              <img src={institutionLogo} alt="" className="w-full h-full object-contain" />
            </div>
          ) : (
            <LogoMark className="w-9 h-9 shrink-0 rounded-lg" />
          )}
          {showLabels && (
            <div className="min-w-0">
              <span className="font-bold text-[15px] leading-none block text-white tracking-tight">
                People<span className="text-brand-400">NIT</span>
              </span>
              <span className="text-[11px] truncate block max-w-42 mt-1" style={{ color: 'var(--fg-sidebar-muted)' }}>
                {showInstitutionBranding ? (institutionName || user?.institutionName || 'School Management') : t('Platform Administration')}
              </span>
            </div>
          )}
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            aria-label={t('Close')}
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Filter */}
      {showLabels && (
        <div className="px-3 pt-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-white/45" aria-hidden />
            <input
              type="search"
              value={navFilter}
              onChange={(e) => setNavFilter(e.target.value)}
              placeholder={t('Filter menu…')}
              aria-label="Filter navigation"
              className="w-full h-9 rounded-lg pl-9 pr-3 text-sm bg-white/7 border border-white/6 text-white placeholder:text-white/45 focus:outline-none focus:border-primary-400/60 focus:bg-white/10 transition-colors"
            />
          </div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
        {entries.map((entry) => {
          if (entry.kind === 'link') {
            if (!roleCanSee(entry.roles, user?.role)) return null;
            if (!matches(entry.label)) return null;
            return (
              <NavLink
                key={entry.to}
                to={entry.to}
                end
                id={`sidebar-nav-${entry.label.toLowerCase().replace(/\s+/g, '-')}`}
                className={({ isActive }) => cn('sidebar-link', isLinkActive(entry.to, isActive) && 'active', collapsed && 'justify-center px-0')}
                title={collapsed ? t(entry.label) : undefined}
                onClick={() => isMobile && setMobileMenuOpen(false)}
              >
                {({ isActive }) => (
                  <>
                    {isLinkActive(entry.to, isActive) && activeBar}
                    <span className="shrink-0">{entry.icon}</span>
                    {showLabels && <span className="truncate">{t(entry.label)}</span>}
                    {showLabels && isPlanLocked(entry.to) && <PlanLock title={t('Upgrade to unlock')} />}
                  </>
                )}
              </NavLink>
            );
          }

          // Category: role-filter, then (if searching) label-filter its children.
          const roleFiltered = entry.children.filter((c) => roleCanSee(c.roles, user?.role));
          const visibleChildren = navQuery ? roleFiltered.filter((c) => matches(c.label)) : roleFiltered;
          if (visibleChildren.length === 0) return null;

          const isOpen = navQuery ? true : openCategory === entry.label;
          const hasActiveChild = visibleChildren.some((c) => location.pathname === c.to);

          return (
            <div key={entry.label}>
              <button
                type="button"
                onClick={() => handleCategoryClick(entry.label)}
                aria-expanded={showLabels ? isOpen : undefined}
                className={cn('sidebar-link w-full', showLabels ? 'justify-between' : 'justify-center px-0', hasActiveChild && 'text-white!')}
                title={collapsed ? t(entry.label) : undefined}
              >
                {hasActiveChild && collapsed && activeBar}
                <span className="flex items-center gap-3 min-w-0">
                  <span className={cn('shrink-0 relative', hasActiveChild && 'text-white')}>
                    {entry.icon}
                    {pendingCount > 0 && !isOpen && visibleChildren.some((c) => c.to === PENDING_VERIFICATIONS_LINK) && (
                      <span aria-hidden className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-brand-500" />
                    )}
                  </span>
                  {showLabels && <span className="truncate">{t(entry.label)}</span>}
                </span>
                {showLabels && (
                  <ChevronDown className={cn('w-3.5 h-3.5 shrink-0 opacity-60 transition-transform duration-200', isOpen && 'rotate-180')} aria-hidden />
                )}
              </button>

              <AnimatePresence initial={false}>
                {isOpen && showLabels && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <div className="ml-[1.35rem] pl-3 border-l border-white/10 my-0.5 space-y-px">
                      {visibleChildren.map((child) => {
                        const isStudentProfile = child.to === '/students' && user?.role === 'STUDENT';
                        const label = isStudentProfile ? 'My Profile' : child.label;
                        return (
                          <NavLink
                            key={`${entry.label}-${child.to}`}
                            to={child.to}
                            end
                            id={`sidebar-nav-${label.toLowerCase().replace(/\s+/g, '-')}`}
                            onClick={() => isMobile && setMobileMenuOpen(false)}
                            className={({ isActive }) =>
                              cn(
                                'flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[13px] transition-colors',
                                isLinkActive(child.to, isActive) ? 'font-semibold' : 'hover:text-white! hover:bg-white/6'
                              )
                            }
                            style={({ isActive }) =>
                              isLinkActive(child.to, isActive)
                                ? { color: 'var(--fg-sidebar-active)', background: 'var(--bg-sidebar-active)' }
                                : { color: 'var(--fg-sidebar-muted)' }
                            }
                          >
                            <span className="truncate">{t(label)}</span>
                            {isPlanLocked(child.to) && <PlanLock title={t('Upgrade to unlock')} />}
                            {child.to === PENDING_VERIFICATIONS_LINK && pendingCount > 0 && (
                              <span
                                className="ml-auto min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold leading-5 text-center bg-brand-500 text-white"
                                aria-label={t('{n} waiting', { n: pendingCount })}
                              >
                                {pendingCount > 99 ? '99+' : pendingCount}
                              </span>
                            )}
                          </NavLink>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      {/* User + collapse */}
      <div className="border-t border-white/8 p-2.5 space-y-1">
        {showLabels ? (
          <div className="flex items-center gap-3 p-2 rounded-lg">
            <Avatar name={`${user?.firstName ?? ''} ${user?.lastName ?? ''}`} src={user?.avatarUrl} size="sm" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs truncate" style={{ color: 'var(--fg-sidebar-muted)' }}>{roleLabelText}</p>
            </div>
            <button
              type="button"
              id="sidebar-logout-btn"
              onClick={handleLogout}
              aria-label={t('Sign out')}
              title={t('Sign out')}
              className="p-1.5 rounded-lg text-white/60 hover:text-red-300 hover:bg-red-500/15 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            id="sidebar-logout-collapsed-btn"
            onClick={handleLogout}
            aria-label={t('Sign out')}
            title={t('Sign out')}
            className="w-full flex items-center justify-center p-2 rounded-lg text-white/60 hover:text-red-300 hover:bg-red-500/15 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}

        {!isMobile && (
          <button
            type="button"
            id="sidebar-collapse-btn"
            onClick={toggleSidebar}
            className="w-full flex items-center justify-center gap-2 p-2 rounded-lg text-white/55 hover:text-white hover:bg-white/6 transition-colors text-xs"
            aria-label={sidebarCollapsed ? t('Expand sidebar') : t('Collapse sidebar')}
            title={sidebarCollapsed ? t('Expand sidebar') : t('Collapse sidebar')}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4" />
                {t('Collapse sidebar')}
              </>
            )}
          </button>
        )}
      </div>
    </aside>
  );
};
