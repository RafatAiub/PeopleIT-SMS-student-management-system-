# Code map: where to change what

## How to use this

1. Find the feature in the **Quick index** below (Ctrl+F the page name or the URL you see in the browser).
2. Go to its block and open the listed files: **Backend** holds data and rules, **Frontend** holds the screens.
3. Read the **Note** line first: it says what else a change can break.
4. After a change, run the listed **Tests** (backend: `npm test` in `backend/`).
5. For everyday edits (text, menu item, DB column, prices, templates) use **Common changes** at the bottom.
6. Ask for changes with: **"On `<page/URL>`, change `<what>` to `<what>`."** Example: "On /fees/collect, change the Collect button text to Receive payment."

Keep this file current: when a feature is added or moved, update its block here, then add a line to [STATUS.md](STATUS.md) and [CHANGELOG.md](../CHANGELOG.md).

## Quick index

| Feature | App URL | Backend folder | Frontend page |
|---|---|---|---|
| **Money & billing** | | | |
| Institution subscription plan and SaaS subscription (old/simple billing: plans, checkout, receipts) | /billing, /billing/checkout-result, /billing/receipt/:paymentId | [modules/billing](../backend/src/modules/billing) | [pages/billing/BillingHome.tsx](../frontend/src/pages/billing/BillingHome.tsx) |
| Platform access levels (full / read-only / disabled when school has not paid) | /account-disabled | [modules/billing](../backend/src/modules/billing) | [pages/billing/platform/AccountDisabled.tsx](../frontend/src/pages/billing/platform/AccountDisabled.tsx) |
| Platform billing for schools (invoices, pay links, reminders, collections - school side) | /billing, /billing/pay/:token, /billing/invoices/:id/print, /billing/demo-checkout | [modules/platformBilling](../backend/src/modules/platformBilling) | [pages/billing/platform/PlatformBillingPage.tsx](../frontend/src/pages/billing/platform/PlatformBillingPage.tsx) |
| Super-admin billing control center (plans, subscriptions, platform invoices, collections, analytics) | /super-admin/billing, /super-admin/billing/invoices/:id/print, /super-admin/billing/receipt/:paymentId | [modules/platformBilling](../backend/src/modules/platformBilling) | [pages/superadmin/SubscriptionBillingPortal.tsx](../frontend/src/pages/superadmin/SubscriptionBillingPortal.tsx) |
| Pricing and plans (free plan, price list, upgrade page and requests, money summary, front-page pricing) | /super-admin/billing?tab=price-list, /dashboard (super-admin), any locked page, /#pricing | [modules/platformBilling](../backend/src/modules/platformBilling) | [components/saas/UpgradePage.tsx](../frontend/src/components/saas/UpgradePage.tsx) |
| Plan features, entitlements and onboarding checklist | /settings?tab=plan | [modules/saas](../backend/src/modules/saas) | [pages/settings/tabs/PlanUsageTab.tsx](../frontend/src/pages/settings/tabs/PlanUsageTab.tsx) |
| Usage and cost report (per school and platform-wide) | /usage, /super-admin/usage | [modules/usage](../backend/src/modules/usage) | [pages/usage/UsageReport.tsx](../frontend/src/pages/usage/UsageReport.tsx) |
| Fee invoices, fee categories, recording payments and receipts (staff side) | /fees, /fees/types | [modules/fees](../backend/src/modules/fees) | [pages/fees/InvoiceList.tsx](../frontend/src/pages/fees/InvoiceList.tsx) |
| Collect fees at the counter (counter payments, refunds, reversals, adjustments) | /fees/collect | [modules/fees/student-fees](../backend/src/modules/fees/student-fees) | [pages/fees/collect/CollectFeePage.tsx](../frontend/src/pages/fees/collect/CollectFeePage.tsx) |
| Monthly fee generation, student fee profiles, late fines and discount requests | /fees | [modules/fees/student-fees](../backend/src/modules/fees/student-fees) | [pages/fees/studentFees/GenerateMonthlyModal.tsx](../frontend/src/pages/fees/studentFees/GenerateMonthlyModal.tsx) |
| Fee settings (Settings > Fees: numbering, fines, discount limits, dues rules) | /settings?tab=fees | [modules/fees/student-fees](../backend/src/modules/fees/student-fees) | [pages/fees/studentFees/FeeSettingsPanel.tsx](../frontend/src/pages/fees/studentFees/FeeSettingsPanel.tsx) |
| Fee concessions and scholarships | /fees | [modules/fees/concessions](../backend/src/modules/fees/concessions) | [pages/fees/ConcessionsTab.tsx](../frontend/src/pages/fees/ConcessionsTab.tsx) |
| Bulk invoicing wizard (invoice a whole class at once) | /fees | [modules/fees/bulk](../backend/src/modules/fees/bulk) | [pages/fees/BulkInvoiceWizard.tsx](../frontend/src/pages/fees/BulkInvoiceWizard.tsx) |
| Online fee payment by parents (bKash, Nagad, SSLCommerz) and reconciliation | /fees (student/guardian), /fees/demo-checkout | [modules/fees](../backend/src/modules/fees) | [pages/fees/MyInvoices.tsx](../frontend/src/pages/fees/MyInvoices.tsx) |
| Fee transaction logs and class fee setup | /fees/assign-classes, /fees/transactions | [modules/fee-setup](../backend/src/modules/fee-setup) | [pages/fees/AssignFeesClasses.tsx](../frontend/src/pages/fees/AssignFeesClasses.tsx) |
| Overdue fee reminders (automatic overdue marking and notices) | - | [modules/fees/overdue](../backend/src/modules/fees/overdue) | - |
| Fee dues, defaulters, due reminders and fee reports | /fees/dues, /fees/reports | [modules/fee-dues](../backend/src/modules/fee-dues) | [pages/fees/dues/DuesPage.tsx](../frontend/src/pages/fees/dues/DuesPage.tsx) |
| Student fee restriction (FEE_RESTRICTED: blocks portal login, results and ID cards when fees are unpaid) | /fees/dues (Restricted tab), /settings?tab=fees&section=dues | [modules/fee-dues](../backend/src/modules/fee-dues) | [pages/fees/dues/RestrictedTab.tsx](../frontend/src/pages/fees/dues/RestrictedTab.tsx) |
| File storage, uploads and record documents (T16) | student profile Documents tab, teacher/staff Documents drawer, every upload field | [modules/files](../backend/src/modules/files) | [components/common/DocumentsPanel.tsx](../frontend/src/components/common/DocumentsPanel.tsx) |
| General ledger, cash book and income vs expense | /ledger | [modules/ledger](../backend/src/modules/ledger) | [pages/ledger/LedgerPage.tsx](../frontend/src/pages/ledger/LedgerPage.tsx) |
| Donations, funds, campaigns, pledges and payouts (Islamic: zakat/sadaqah) | /donations, /donations/mine, /donations/receipt/:id | [modules/donations](../backend/src/modules/donations) | [pages/donations/DonationsPage.tsx](../frontend/src/pages/donations/DonationsPage.tsx) |
| Payroll salary components (allowances and deductions per staff member) | /hr | [modules/payroll-components](../backend/src/modules/payroll-components) | [pages/hr/SalaryComponentsTab.tsx](../frontend/src/pages/hr/SalaryComponentsTab.tsx) |
| SMS credits wallet, credit packs, purchases, sender IDs and delivery reports | /sms, /sms/receipt/:id, /super-admin/sms | [modules/sms-credits](../backend/src/modules/sms-credits) | [pages/sms/SmsCreditsPage.tsx](../frontend/src/pages/sms/SmsCreditsPage.tsx) |
| Print designs (invoice and receipt templates, PDF, bulk print, export) | /settings?tab=print | [modules/print-templates](../backend/src/modules/print-templates) | [pages/settings/print/PrintDesignsTab.tsx](../frontend/src/pages/settings/print/PrintDesignsTab.tsx) |
| **Academics** | | | |
| Classes, sections, mediums, streams, shifts, semesters (academic setup) | /academics/classes, /academics/sections, /academics/mediums, /academics/streams, /academics/shifts, /academics/semesters | [modules/academics](../backend/src/modules/academics) | [pages/academics/Classes.tsx](../frontend/src/pages/academics/Classes.tsx) |
| Assign class teacher / assign students to class | /academics/assign-class-teacher, /academics/assign-student-class | [modules/academics](../backend/src/modules/academics) | [pages/academics/AssignClassTeacher.tsx](../frontend/src/pages/academics/AssignClassTeacher.tsx) |
| Subjects catalogue and subject offerings per class | /academics/subjects | [modules/curriculum](../backend/src/modules/curriculum) | [pages/academics/Subjects.tsx](../frontend/src/pages/academics/Subjects.tsx) |
| Session years (academic years) and year events | /academics/session-years | [modules/session-years](../backend/src/modules/session-years) | [pages/academics/SessionYears.tsx](../frontend/src/pages/academics/SessionYears.tsx) |
| Create and publish exams | /exams | [modules/exams](../backend/src/modules/exams) | [pages/exams/ManageExam.tsx](../frontend/src/pages/exams/ManageExam.tsx) |
| Exam timetable (exam routine) | /exams/timetable | [modules/exams](../backend/src/modules/exams) | [pages/exams/ExamTimetable.tsx](../frontend/src/pages/exams/ExamTimetable.tsx) |
| Admit cards and seat plans (exam rooms, seat assignment, door sheets, QR verify) | /exams/admit-cards, /exams/seat-plan, /verify/admit/:token | [modules/admit-cards](../backend/src/modules/admit-cards) | [pages/exams/AdmitCards.tsx](../frontend/src/pages/exams/AdmitCards.tsx) |
| Exam result overview (class results by exam) | /exams/result | [modules/exams](../backend/src/modules/exams) | [pages/exams/ExamResult.tsx](../frontend/src/pages/exams/ExamResult.tsx) |
| Grading scales (grade bands / GPA) | /grading | [modules/grading](../backend/src/modules/grading) | [pages/grading/GradingScales.tsx](../frontend/src/pages/grading/GradingScales.tsx) |
| Marks entry, result sheet and student marksheet | /results | [modules/results](../backend/src/modules/results) | [pages/results/MarksEntry.tsx](../frontend/src/pages/results/MarksEntry.tsx) |
| Report card PDF | /results | [modules/results](../backend/src/modules/results) | [pages/results/marks/ReportCardDrawer.tsx](../frontend/src/pages/results/marks/ReportCardDrawer.tsx) |
| My exam results (student/guardian view) | /results | [modules/results](../backend/src/modules/results) | [pages/results/MyExamResults.tsx](../frontend/src/pages/results/MyExamResults.tsx) |
| Merit list, class performance and result insights | /results/merit-list, /results/class-performance | [modules/results](../backend/src/modules/results) | [pages/results/MeritList.tsx](../frontend/src/pages/results/MeritList.tsx) |
| Transcript and progress report | /results/transcript | [modules/results](../backend/src/modules/results) | [pages/results/TranscriptPage.tsx](../frontend/src/pages/results/TranscriptPage.tsx) |
| Lecture materials (class notes/files) | /lectures | [modules/lectures](../backend/src/modules/lectures) | [pages/lacture/Lacture.tsx](../frontend/src/pages/lacture/Lacture.tsx) |
| Assignments and student submissions | /lectures | [modules/assignments](../backend/src/modules/assignments) | [pages/lacture/AssignmentFormModal.tsx](../frontend/src/pages/lacture/AssignmentFormModal.tsx) |
| Class timetable (period grid, class/teacher views, PDF) | /timetables, /timetable/create, /timetable/class, /timetable/teacher | [modules/timetables](../backend/src/modules/timetables) | [pages/timetables/TimetableGrid.tsx](../frontend/src/pages/timetables/TimetableGrid.tsx) |
| Student promotion to next class/year | /promotion | [modules/promotion](../backend/src/modules/promotion) | [pages/promotion/Promotion.tsx](../frontend/src/pages/promotion/Promotion.tsx) |
| Daily student attendance (entry, monthly, report, my view) | /attendance, /attendance/monthly, /attendance/report | [modules/attendance](../backend/src/modules/attendance) | [pages/attendance/AttendanceEntry.tsx](../frontend/src/pages/attendance/AttendanceEntry.tsx) |
| Subject-wise (period) attendance | /subject-attendance | [modules/subject-attendance](../backend/src/modules/subject-attendance) | [pages/subject-attendance/SubjectAttendancePage.tsx](../frontend/src/pages/subject-attendance/SubjectAttendancePage.tsx) |
| Character, behaviour points and badges (Islamic) | /character, /character/mine | [modules/character](../backend/src/modules/character) | [pages/character/CharacterPage.tsx](../frontend/src/pages/character/CharacterPage.tsx) |
| Qur'an / Hifz tracker (halaqas, daily sabaq/sabqi/manzil, 30-para progress, reports, parent view; module `islamic.hifz`, permission `hifz`) | /hifz, /hifz/mine | [modules/hifz](../backend/src/modules/hifz) | [pages/hifz/HifzPage.tsx](../frontend/src/pages/hifz/HifzPage.tsx) |
| Coaching mode (batches with days/time/seats, enrol/drop, one-time or instalment course fees billed as normal invoices, enrol from enquiry, automatic instalment SMS reminders, monthly tutor pay report; module `coaching`, permission `coaching`) | /coaching, /coaching/batches/:id, /coaching/tutor-pay, enquiry drawer | [modules/coaching](../backend/src/modules/coaching) | [pages/coaching/BatchesPage.tsx](../frontend/src/pages/coaching/BatchesPage.tsx) |
| Holidays and holiday calendar | /holidays | [modules/holidays](../backend/src/modules/holidays) | [pages/holidays/ManageHoliday.tsx](../frontend/src/pages/holidays/ManageHoliday.tsx) |
| AI hub (insights, ask, compose, risk, forecast, workload tabs) | /ai, /ai-insights | [modules/ai](../backend/src/modules/ai) | [pages/ai/AiHub.tsx](../frontend/src/pages/ai/AiHub.tsx) |
| AI drafts review (report-card comments, generated text) | /ai/review | [modules/ai](../backend/src/modules/ai) | [pages/ai/AiDrafts.tsx](../frontend/src/pages/ai/AiDrafts.tsx) |
| AI knowledge base, guardian chat and public admission assistant | /ai/knowledge, /ai/assistant, /admission-assistant/:slug | [modules/ai](../backend/src/modules/ai) | [pages/ai/KnowledgeBase.tsx](../frontend/src/pages/ai/KnowledgeBase.tsx) |
| AI settings per task (provider/model, on/off, monthly cap; super admin platform defaults) and AI usage/cost (Track H) | /ai/settings, /ai/usage | [modules/ai](../backend/src/modules/ai) | [pages/ai/AiSettingsPage.tsx](../frontend/src/pages/ai/AiSettingsPage.tsx) |
| **People & access** | | | |
| Log in, sign up, verify email, reset password | /login, /register, /verify-email, /reset-password | [modules/auth](../backend/src/modules/auth) | [pages/Login.tsx](../frontend/src/pages/Login.tsx) |
| Two-factor login and active sessions (log out everywhere) | /settings?tab=security | [modules/auth](../backend/src/modules/auth) | [pages/settings/SecuritySettings.tsx](../frontend/src/pages/settings/SecuritySettings.tsx) |
| Student list, add/edit/delete students, student profile | /students, /students/:id | [modules/students](../backend/src/modules/students) | [pages/students/StudentList.tsx](../frontend/src/pages/students/StudentList.tsx) |
| Admit a new student (admission wizard) | /students/admission | [modules/students](../backend/src/modules/students) | [pages/students/StudentsAdmission.tsx](../frontend/src/pages/students/StudentsAdmission.tsx) |
| Online admission applications (public form + approve) | /apply-admission (public), /students/online-registrations | [modules/students](../backend/src/modules/students) | [pages/public/StudentRegistration.tsx](../frontend/src/pages/public/StudentRegistration.tsx) |
| Bulk import students, assign roll numbers, reset student password | /students/bulk-data, /students/assign-roll-no, /students/reset-password | [modules/students](../backend/src/modules/students) | [pages/students/AddBulkData.tsx](../frontend/src/pages/students/AddBulkData.tsx) |
| Guardians / parents list and guardian-child links | /parents | [modules/guardians](../backend/src/modules/guardians) | [pages/parents/ParentsList.tsx](../frontend/src/pages/parents/ParentsList.tsx) |
| Family profile (siblings, shared guardians, family payments) | /families, /families/:id, /family/mine | [modules/families](../backend/src/modules/families) | [pages/families/FamilyPages.tsx](../frontend/src/pages/families/FamilyPages.tsx) |
| Staff list and staff roles (designations) | /staff, /staff/roles | [modules/staff](../backend/src/modules/staff) | [pages/staff/StaffList.tsx](../frontend/src/pages/staff/StaffList.tsx) |
| Teacher/staff Bangladesh details (NID, MPO, pay grade, bank, education; Track D) | /staff edit, /teacher/details edit | [modules/employee-details](../backend/src/modules/employee-details) | [components/employee/EmployeeBdDetails.tsx](../frontend/src/components/employee/EmployeeBdDetails.tsx) |
| Add teacher / teacher details | /teacher/add, /teacher/details | [modules/users](../backend/src/modules/users) | [pages/teacher/AddNewTeacher.tsx](../frontend/src/pages/teacher/AddNewTeacher.tsx) |
| Staff/teacher record page + student associations panel (Track E) | /staff/:userId, /students/:id | [modules/staff-record](../backend/src/modules/staff-record) | [pages/staff/record/StaffRecord.tsx](../frontend/src/pages/staff/record/StaffRecord.tsx) |
| Staff attendance (register, report, my attendance) | /staff-attendance, /staff-attendance/me | [modules/staff-attendance](../backend/src/modules/staff-attendance) | [pages/staff-attendance/StaffAttendancePage.tsx](../frontend/src/pages/staff-attendance/StaffAttendancePage.tsx) |
| HR and payroll (staff profiles, salary, payslips) | /hr | [modules/hr](../backend/src/modules/hr) | [pages/hr/HrPayrollManagement.tsx](../frontend/src/pages/hr/HrPayrollManagement.tsx) |
| Leave (types, requests, approvals, report) | /leave/requests, /leave/student, /leave/settings, /leave/report | [modules/leave](../backend/src/modules/leave) | [pages/leave/LeaveRequestManagement.tsx](../frontend/src/pages/leave/LeaveRequestManagement.tsx) |
| User accounts (create/edit users, change password) | /users | [modules/users](../backend/src/modules/users) | [pages/users/Users.tsx](../frontend/src/pages/users/Users.tsx) |
| Approve self sign-ups (pending registrations) | /users | [modules/users](../backend/src/modules/users) | [pages/users/PendingRegistrations.tsx](../frontend/src/pages/users/PendingRegistrations.tsx) |
| Roles and permissions editor (custom roles, per-user access) | /settings?tab=permissions | [modules/permissions](../backend/src/modules/permissions) | [pages/settings/permissions/PermissionsTab.tsx](../frontend/src/pages/settings/permissions/PermissionsTab.tsx) |
| Branches (multi-campus) and branch scoping | /settings?tab=branches | [modules/branches](../backend/src/modules/branches) | [pages/settings/tabs/BranchesTab.tsx](../frontend/src/pages/settings/tabs/BranchesTab.tsx) |
| School profile and settings | /settings?tab=profile | [modules/institution](../backend/src/modules/institution) | [pages/settings/Settings.tsx](../frontend/src/pages/settings/Settings.tsx) |
| Module switches (turn features on/off per school; Madrasa mode master switch logic in `frontend/src/lib/madrasa.ts`) | /settings?tab=modules | [modules/institution](../backend/src/modules/institution) | [pages/settings/tabs/ModulesTab.tsx](../frontend/src/pages/settings/tabs/ModulesTab.tsx) |
| Super-admin: manage institutions (tenants) | /super-admin/institutions | [modules/institution](../backend/src/modules/institution) | [pages/AdminDashboard.tsx](../frontend/src/pages/AdminDashboard.tsx) |
| New school applications (public apply + super-admin approve) | /apply (public), /super-admin/applications | [modules/institution-application](../backend/src/modules/institution-application) | [pages/public/ApplyInstitution.tsx](../frontend/src/pages/public/ApplyInstitution.tsx) |
| Authorized emails (allow-list for school sign-up) | /super-admin/authorized-emails | [modules/authorized-email](../backend/src/modules/authorized-email) | [pages/superadmin/AuthorizedEmails.tsx](../frontend/src/pages/superadmin/AuthorizedEmails.tsx) |
| List data tools: filters, saved views, bulk edit/delete, import wizard (Track G; Students, Guardians, Enquiries lists) | /students, /parents, /admissions/enquiries | [modules/data-tools](../backend/src/modules/data-tools) | [components/datatools/ListToolsBar.tsx](../frontend/src/components/datatools/ListToolsBar.tsx) |
| Properties / custom fields on every object (T17: definitions, groups, values, activity timeline) | /settings/properties (old /settings/custom-fields redirects) | [modules/custom-fields](../backend/src/modules/custom-fields) | [pages/settings/properties/PropertiesSettings.tsx](../frontend/src/pages/settings/properties/PropertiesSettings.tsx) |
| ID cards (design templates, generate, my card, verify) | /id-cards/builder, /id-cards/designer, /id-cards/generate, /id-cards/mine, /verify/:token | [modules/idcards](../backend/src/modules/idcards) | [pages/idcards/IdCardTemplateBuilder.tsx](../frontend/src/pages/idcards/IdCardTemplateBuilder.tsx) |
| QR check-in (kiosk scan, QR codes, my QR) | /qr/kiosk, /qr/codes, /qr/me | [modules/qr-checkin](../backend/src/modules/qr-checkin) | [pages/qr/QrKioskPage.tsx](../frontend/src/pages/qr/QrKioskPage.tsx) |
| Dashboards (admin, teacher, guardian, student, accountant etc.) | / (DashboardRouter picks by role), /teacher | [modules/reports](../backend/src/modules/reports) | [pages/AdminDashboard.tsx](../frontend/src/pages/AdminDashboard.tsx) |
| Principal "Today" screen (money, family dues, parent TrxIDs, attendance, admissions, approvals, AI risk cards; also on top of the ADMIN dashboard) | /today | [modules/today](../backend/src/modules/today) | [pages/today/TodayPage.tsx](../frontend/src/pages/today/TodayPage.tsx) |
| First-time setup wizard (onboarding checklist) | /onboarding/setup | [modules/saas](../backend/src/modules/saas) | [pages/onboarding/SetupWizard.tsx](../frontend/src/pages/onboarding/SetupWizard.tsx) |
| **Communication & website** | | | |
| Direct messages (one-to-one chat) | /messages | [modules/messages](../backend/src/modules/messages) | [pages/communication/Messages.tsx](../frontend/src/pages/communication/Messages.tsx) |
| Notice board | /notices | [modules/notices](../backend/src/modules/notices) | [pages/notices/NoticeBoard.tsx](../frontend/src/pages/notices/NoticeBoard.tsx) |
| Web push notifications + Android app (TWA) | (opt-in card after sign-in; Settings → Notifications) | [modules/push](../backend/src/modules/push) | [pwa/usePush.ts](../frontend/src/pwa/usePush.ts) |
| In-app notifications bell and delivery engine (in-app / email / SMS channels) | (bell in top header) | [modules/notifications](../backend/src/modules/notifications) | [components/Layout/Header.tsx](../frontend/src/components/Layout/Header.tsx) |
| Notification preferences and message templates (Settings) | /settings?tab=notifications and /settings?tab=email-templates | [modules/notifications](../backend/src/modules/notifications) | [pages/settings/tabs/NotificationsTab.tsx](../frontend/src/pages/settings/tabs/NotificationsTab.tsx) |
| Custom notifications (admin broadcast to users) | /custom-notifications | [modules/notifications](../backend/src/modules/notifications) | [pages/communication/CustomNotifications.tsx](../frontend/src/pages/communication/CustomNotifications.tsx) |
| Transactional email engine (Brevo sending, templates, daily budget, bounce suppression, unsubscribe) | - | [modules/email](../backend/src/modules/email) | - |
| Email delivery portal (super admin: logs, suppressions, test send, template preview) | /super-admin/email | [modules/email](../backend/src/modules/email) | [pages/superadmin/EmailDeliveryPortal.tsx](../frontend/src/pages/superadmin/EmailDeliveryPortal.tsx) |
| SMS / email campaigns and message groups | /communication/campaigns | [modules/campaigns](../backend/src/modules/campaigns) | [pages/communication/campaigns/CampaignsPage.tsx](../frontend/src/pages/communication/campaigns/CampaignsPage.tsx) |
| Admission enquiries (list, status board, funnel, convert to application) | /admissions/enquiries | [modules/enquiries](../backend/src/modules/enquiries) | [pages/admissions/EnquiriesPage.tsx](../frontend/src/pages/admissions/EnquiriesPage.tsx) |
| Public admission enquiry form and application status check | /admission-enquiry and /admission-status | [modules/enquiries](../backend/src/modules/enquiries) | [pages/admissions/PublicEnquiryPage.tsx](../frontend/src/pages/admissions/PublicEnquiryPage.tsx) |
| Admissions CRM extras (pipeline stages, tasks, timeline, contacts, duplicates/merge, conversion report) | /admissions/enquiries (tabs) and /admissions/tasks | [modules/crm](../backend/src/modules/crm) | [pages/admissions/StageBoard.tsx](../frontend/src/pages/admissions/StageBoard.tsx) |
| Public front page (logged-out visitors at /) | / (signed in: dashboard) | none | [pages/public/Landing.tsx](../frontend/src/pages/public/Landing.tsx) + sections in [pages/public/landing/](../frontend/src/pages/public/landing) (kit = fonts/tokens/Shot/Frame/Phone/lightbox/counter, Hero, Showcase = sticky school showcase + finance, Platform = AI + sideways admissions/website/chat + searchable features, Sections = parents+madrasa/FAQ/closing, Steps = get-started steps + fact table), screenshots in [public/landing/](../frontend/public/landing): retake with `node scripts/capture-landing-shots.cjs <dir> en|bn` against `sms_showcase`, then crop/convert with `scripts/build-landing-images.py`, Bangla in [i18n/bn.landing.ts](../frontend/src/i18n/bn.landing.ts), route `HomeRoute` in App.tsx. Brand tokens: [styles/theme.css](../frontend/src/styles/theme.css) (`primary` ink, `brand` red) and buttons in [styles/index.css](../frontend/src/styles/index.css); guard `node scripts/check-brand.cjs` |
| Platform sales leads and Request-a-demo form | /request-demo and /super-admin/leads | [modules/lead](../backend/src/modules/lead) | [pages/public/RequestDemo.tsx](../frontend/src/pages/public/RequestDemo.tsx) |
| Parent-teacher appointments (slots, bookings, PTM days, reminders) | /appointments and /settings?tab=appointments | [modules/appointments](../backend/src/modules/appointments) | [pages/appointments/AppointmentsPage.tsx](../frontend/src/pages/appointments/AppointmentsPage.tsx) |
| Events calendar | /events | [modules/events](../backend/src/modules/events) | [pages/events/Events.tsx](../frontend/src/pages/events/Events.tsx) |
| Website builder: site settings, pages, page editor, media, blog posts, forms, navigation, design | /website-builder (?tab=...) and /website-builder/pages/:id | [modules/sites](../backend/src/modules/sites) | [pages/website/WebsiteBuilder.tsx](../frontend/src/pages/website/WebsiteBuilder.tsx) |
| Website custom domains | /website-builder?tab=domains | [modules/sites](../backend/src/modules/sites) | [pages/website/tabs/DomainsTab.tsx](../frontend/src/pages/website/tabs/DomainsTab.tsx) |
| School profile website content (committee, albums, downloads, admission circulars, staff visibility, compliance checklist) | /website-builder?tab=profile / ?tab=content | [modules/sites](../backend/src/modules/sites) | [pages/website/tabs/ProfileTab.tsx](../frontend/src/pages/website/tabs/ProfileTab.tsx) |
| Website collections and custom code modules | /website-builder?tab=modules | [modules/sites](../backend/src/modules/sites) | [pages/website/tabs/ModulesTab.tsx](../frontend/src/pages/website/tabs/ModulesTab.tsx) |
| Website shop and online courses (commerce + LMS, customer accounts) | /website-builder?tab=shop / ?tab=courses; public /s/:subdomain/shop etc. | [modules/sites](../backend/src/modules/sites) | [pages/website/tabs/ShopTab.tsx](../frontend/src/pages/website/tabs/ShopTab.tsx) |
| Public website renderer (what visitors see) | /s/:subdomain/* (or custom domain) | [modules/sites](../backend/src/modules/sites) | [site/PublicSite.tsx](../frontend/src/site/PublicSite.tsx) |
| AI website generation and ZIP site import | /website-builder | [modules/sites](../backend/src/modules/sites) | [pages/website/GenerateAiModal.tsx](../frontend/src/pages/website/GenerateAiModal.tsx) |
| Support tickets (school to platform helpdesk) | /support and /super-admin/support | [modules/support](../backend/src/modules/support) | [pages/support/SupportTickets.tsx](../frontend/src/pages/support/SupportTickets.tsx) |
| Developer API keys and read-only public API | /developer | [modules/api-keys](../backend/src/modules/api-keys) | [pages/developer/DeveloperSettings.tsx](../frontend/src/pages/developer/DeveloperSettings.tsx) |
| Outgoing webhooks (event notifications to other systems) | /developer (Webhooks tab) | [modules/webhooks](../backend/src/modules/webhooks) | [pages/developer/WebhooksTab.tsx](../frontend/src/pages/developer/WebhooksTab.tsx) |
| Help center and What's new changelog | /help and /help/whats-new | - | [pages/help/HelpCenter.tsx](../frontend/src/pages/help/HelpCenter.tsx) |
| Public sign-up pages (school application, student registration) | /apply and /apply-admission | [modules/institution-application](../backend/src/modules/institution-application) | [pages/public/ApplyInstitution.tsx](../frontend/src/pages/public/ApplyInstitution.tsx) |
| Legal pages (Terms, Privacy, Refund) and consent checkbox | /terms, /privacy, /refund | - | [pages/legal/LegalPage.tsx](../frontend/src/pages/legal/LegalPage.tsx) |
| Shared school mailbox | - | - | - |
| **Operations** | | | |
| Library: books, issue/return, fines, overdue | /library | [modules/library](../backend/src/modules/library) | [pages/library/LibraryManagement.tsx](../frontend/src/pages/library/LibraryManagement.tsx) |
| Library: student/guardian 'my issued books' view | /library | [modules/library](../backend/src/modules/library) | [pages/library/MyLibraryIssues.tsx](../frontend/src/pages/library/MyLibraryIssues.tsx) |
| Inventory & assets: assets, allocation, maintenance, stock, purchases | /inventory | [modules/inventory](../backend/src/modules/inventory) | [pages/inventory/InventoryHub.tsx](../frontend/src/pages/inventory/InventoryHub.tsx) |
| Transport: vehicles, routes, stops, student assignments, transport fees | /transport | [modules/transport](../backend/src/modules/transport) | [pages/transport/TransportManagement.tsx](../frontend/src/pages/transport/TransportManagement.tsx) |
| Reports page (classic reports) | /reports | [modules/reports](../backend/src/modules/reports) | [pages/reports/Reports.tsx](../frontend/src/pages/reports/Reports.tsx) |
| Analytics dashboards (finance, academic, attendance, admissions) + saved views | /analytics | [modules/reports](../backend/src/modules/reports) | [pages/analytics/AnalyticsHub.tsx](../frontend/src/pages/analytics/AnalyticsHub.tsx) |
| Scheduled reports (email reports on a schedule) | /analytics/schedules | [modules/reports](../backend/src/modules/reports) | [pages/analytics/ScheduledReports.tsx](../frontend/src/pages/analytics/ScheduledReports.tsx) |
| Data export (download all school data) | /data-export | [modules/data-export](../backend/src/modules/data-export) | [pages/data-export/DataExport.tsx](../frontend/src/pages/data-export/DataExport.tsx) |
| **App-wide core** | | | |
| Trash & restore (recycle bin) | /settings/trash | [modules/trash](../backend/src/modules/trash) | [pages/settings/trash/TrashPage.tsx](../frontend/src/pages/settings/trash/TrashPage.tsx) |
| System info / system update page | /system-update | [modules/system](../backend/src/modules/system) | [pages/settings/SystemUpdate.tsx](../frontend/src/pages/settings/SystemUpdate.tsx) |
| School Settings page (profile, branding, grading, notifications, locale, plan, branches, fees, print) | /settings | [modules/institution](../backend/src/modules/institution) | [pages/settings/Settings.tsx](../frontend/src/pages/settings/Settings.tsx) |
| Settings -> Modules (turn optional/Islamic features on or off) | /settings?tab=modules | [modules/institution](../backend/src/modules/institution) | [pages/settings/tabs/ModulesTab.tsx](../frontend/src/pages/settings/tabs/ModulesTab.tsx) |
| Settings -> Permissions (role grids, custom roles, user access) | /settings?tab=permissions | [modules/permissions](../backend/src/modules/permissions) | [pages/settings/permissions/PermissionsTab.tsx](../frontend/src/pages/settings/permissions/PermissionsTab.tsx) |
| Design system showcase page | /design-system | - | [pages/design-system/DesignSystem.tsx](../frontend/src/pages/design-system/DesignSystem.tsx) |
| App-wide: backend env/config | - | [config](../backend/src/config) | - |
| App-wide: auth, permission and module middleware | - | [middleware](../backend/src/middleware) | - |
| App-wide: security (rate limits, HTTP headers, production env checks, scheduler locks, token rotation; see docs/features/P6-security.md) | - | [config/httpSecurity.ts](../backend/src/config/httpSecurity.ts), [middleware/rateLimits.ts](../backend/src/middleware/rateLimits.ts), [config/envChecks.ts](../backend/src/config/envChecks.ts), [utils/advisoryLock.ts](../backend/src/utils/advisoryLock.ts), [auth/auth.security.ts](../backend/src/modules/auth/auth.security.ts), [config/trustProxy.ts](../backend/src/config/trustProxy.ts) (`TRUST_PROXY` parsing), [system/platformDebug.routes.ts](../backend/src/modules/system/platformDebug.routes.ts) (super-admin `GET /platform/debug/client-ip`); audit fixes 2026-12-23 in [features/sec-fixes.md](features/sec-fixes.md), tests [sec-fixes.test.ts](../backend/tests/sec-fixes.test.ts); follow-ups [features/sec-fixes-2.md](features/sec-fixes-2.md) ([utils/clientIp.ts](../backend/src/utils/clientIp.ts) for stored IPs, website learner token version + email verify, tests [sec-fixes-2.test.ts](../backend/tests/sec-fixes-2.test.ts)) | - |
| App-wide: background jobs & queues (schedulers, BullMQ) | - | [queues](../backend/src/queues) | - |
| App-wide: SMS sending | - | [utils](../backend/src/utils) | - |
| App-wide: email sending | - | [modules/email](../backend/src/modules/email) | [pages/settings/tabs/EmailTemplatesTab.tsx](../frontend/src/pages/settings/tabs/EmailTemplatesTab.tsx) |
| App-wide: PDF generation & Bangla fonts | - | [utils](../backend/src/utils) | - |
| App-wide: database schema & migrations | - | [backend/prisma](../backend/prisma) | - |
| App-wide: frontend router (all page URLs) | - | - | [App.tsx](../frontend/src/App.tsx) |
| App-wide: sidebar / navigation | - | - | [components/Layout/Sidebar.tsx](../frontend/src/components/Layout/Sidebar.tsx) |
| App-wide: Bangla/English text | - | - | [i18n/index.ts](../frontend/src/i18n/index.ts) |
| App-wide: API client & React Query hooks | - | - | [api/client.ts](../frontend/src/api/client.ts) |
| App-wide: theme, colours & design tokens | - | - | [styles/theme.css](../frontend/src/styles/theme.css) |
| App-wide: backend test setup | - | [backend/tests](../backend/tests) | - |
| App-wide: local dev scripts | - | [scripts](../scripts) | - |

## Money & billing

### Institution subscription plan and SaaS subscription (old/simple billing: plans, checkout, receipts)

- **App URL:** /billing, /billing/checkout-result, /billing/receipt/:paymentId
- **API:** `/api/v1/billing (tenant), /api/v1/billing/super-admin, /api/v1/billing/gateway`
- **Backend:** [backend/src/modules/billing/](../backend/src/modules/billing): [billing.routes.ts](../backend/src/modules/billing/billing.routes.ts), [billing.service.ts](../backend/src/modules/billing/billing.service.ts), [billing.controller.ts](../backend/src/modules/billing/billing.controller.ts), [billing.repository.ts](../backend/src/modules/billing/billing.repository.ts), [subscriptionLifecycle.ts](../backend/src/modules/billing/subscriptionLifecycle.ts), [billing.notifications.ts](../backend/src/modules/billing/billing.notifications.ts), [sslcommerz.client.ts](../backend/src/modules/billing/gateways/sslcommerz.client.ts)
- **Frontend:** [pages/billing/BillingHome.tsx](../frontend/src/pages/billing/BillingHome.tsx), [pages/billing/SubscriptionOverview.tsx](../frontend/src/pages/billing/SubscriptionOverview.tsx), [pages/billing/CheckoutResult.tsx](../frontend/src/pages/billing/CheckoutResult.tsx), [pages/billing/PaymentReceipt.tsx](../frontend/src/pages/billing/PaymentReceipt.tsx), [api/billing.api.ts](../frontend/src/api/billing.api.ts)
- **DB models:** `Plan`, `PlanPrice`, `Subscription`, `SubscriptionPayment`
- **Tests:** [billing-notifications.test.ts](../backend/tests/billing-notifications.test.ts), [billing-plan-delete.test.ts](../backend/tests/billing-plan-delete.test.ts), [p0-subscription-access.test.ts](../backend/tests/p0-subscription-access.test.ts)
- **Feature doc:** [docs/features/P0-fixes.md](features/P0-fixes.md)
- **Note:** BillingHome switches to PlatformBillingPage when the school has a platform billing profile or is on the Free plan; tenant routes are ADMIN-only via requireRole.

### Platform access levels (full / read-only / disabled when school has not paid)

- **App URL:** /account-disabled
- **API:** `(global middleware on /api/)`
- **Backend:** [backend/src/modules/billing/](../backend/src/modules/billing): [accessLevel.ts](../backend/src/modules/billing/accessLevel.ts), [platformBilling.access.ts](../backend/src/modules/platformBilling/platformBilling.access.ts), [readonly.middleware.ts](../backend/src/middleware/readonly.middleware.ts), [tenant.middleware.ts](../backend/src/middleware/tenant.middleware.ts), [app.ts](../backend/src/app.ts)
- **Frontend:** [pages/billing/platform/AccountDisabled.tsx](../frontend/src/pages/billing/platform/AccountDisabled.tsx), [pages/billing/platform/PlatformBillingBanner.tsx](../frontend/src/pages/billing/platform/PlatformBillingBanner.tsx), [components/common/SubscriptionBanner.tsx](../frontend/src/components/common/SubscriptionBanner.tsx), [components/common/SubscriptionInactiveNotice.tsx](../frontend/src/components/common/SubscriptionInactiveNotice.tsx), [api/client.ts](../frontend/src/api/client.ts)
- **DB models:** `Subscription`, `InstitutionBillingProfile`, `PlatformInvoice`
- **Tests:** [p0-subscription-access.test.ts](../backend/tests/p0-subscription-access.test.ts), [p1-platform-billing-logic.test.ts](../backend/tests/p1-platform-billing-logic.test.ts), [platform-billing-logic.test.ts](../frontend/src/pages/billing/platform/__tests__/platform-billing-logic.test.ts)
- **Feature doc:** [docs/features/P1-platform-billing.md](features/P1-platform-billing.md)
- **Note:** enforceReadOnly is mounted app-wide on /api/ in app.ts; a change here affects every module, and frontend api/client.ts reacts to the error codes.

### Pricing and plans (free plan, price list, upgrade page and requests, money summary, front-page pricing)

- **App URL:** /super-admin/billing?tab=price-list, super-admin /dashboard, any locked page (fees, exams, results, website builder, campaigns, SMS, AI), /#pricing
- **API:** `/api/v1/public/pricing`, `/api/v1/billing/platform-admin/price-list`, `/api/v1/billing/platform-admin/summary`, `/api/v1/billing/platform-admin/upgrade-requests`, `/api/v1/billing/platform-admin/institutions/:id/upgrade`, `/api/v1/billing/platform/upgrade-requests`
- **Backend:** [priceList.logic.ts](../backend/src/modules/platformBilling/priceList.logic.ts), [priceList.service.ts](../backend/src/modules/platformBilling/priceList.service.ts), [planUpgrade.service.ts](../backend/src/modules/platformBilling/planUpgrade.service.ts), SLAB branch in [platformBilling.logic.ts](../backend/src/modules/platformBilling/platformBilling.logic.ts); `requireFeature` in the fees, fee-dues, fee-setup, exams, results, sites, campaigns, sms-credits and ai routers; portal block in [auth.service.ts](../backend/src/modules/auth/auth.service.ts)
- **Frontend:** [components/saas/UpgradePage.tsx](../frontend/src/components/saas/UpgradePage.tsx), [components/saas/PlanRouteGate.tsx](../frontend/src/components/saas/PlanRouteGate.tsx), [api/pricing.api.ts](../frontend/src/api/pricing.api.ts), [lib/pricing.ts](../frontend/src/lib/pricing.ts), [pages/superadmin/billing/PriceListTab.tsx](../frontend/src/pages/superadmin/billing/PriceListTab.tsx), [pages/dashboards/PlatformMoneySummary.tsx](../frontend/src/pages/dashboards/PlatformMoneySummary.tsx), [pages/public/landing/Pricing.tsx](../frontend/src/pages/public/landing/Pricing.tsx), [i18n/bn.pricing.ts](../frontend/src/i18n/bn.pricing.ts)
- **DB models:** `PlatformPriceList`, `PlanUpgradeRequest`, plans `plan-free` / `plan-standard` with `PlanFeature`, `PlatformPricingModel.SLAB`
- **Permission key:** SUPER_ADMIN for platform-admin routes; school ADMIN for upgrade requests
- **Tests:** [pricing-logic.test.ts](../backend/tests/pricing-logic.test.ts), [pricing-api.test.ts](../backend/tests/pricing-api.test.ts), [pricing-locks.test.ts](../backend/tests/pricing-locks.test.ts), [pricing-upgrade.test.ts](../backend/tests/pricing-upgrade.test.ts), [lib/__tests__/pricing.test.ts](../frontend/src/lib/__tests__/pricing.test.ts)
- **Feature doc:** [docs/features/pricing-plans.md](features/pricing-plans.md)
- **Self-serve (2026-12-20):** sign-up `POST /api/v1/institution-applications/signup` then `/signup/verify` (emailed 6-digit code) and `/signup/resend` ([signup.service.ts](../backend/src/modules/institution-application/signup.service.ts); model `PendingSignup`, migration `20261220200000_signup_email_code`; code email `signupCodeEmail` in `email/templates/auth.templates.ts`; page rules in [signup.logic.ts](../frontend/src/pages/public/signup.logic.ts) with `__tests__/signup-logic.test.ts`), trial and upgrade `POST /api/v1/billing/platform/trial` and `/upgrade-now` ([planUpgrade.service.ts](../backend/src/modules/platformBilling/planUpgrade.service.ts)), drop to Free and restore on payment ([selfServe.service.ts](../backend/src/modules/platformBilling/selfServe.service.ts), run by `runBillingCycle`), bank transfer provider (migration `20261220100000_selfserve_bank`). Frontend: `/signup` ([ApplyInstitution.tsx](../frontend/src/pages/public/ApplyInstitution.tsx)), [components/saas/PlanActions.tsx](../frontend/src/components/saas/PlanActions.tsx), trial banner in [PlatformBillingBanner.tsx](../frontend/src/pages/billing/platform/PlatformBillingBanner.tsx), Free schools routed to the bill page in [BillingHome.tsx](../frontend/src/pages/billing/BillingHome.tsx). Tests: `selfserve-logic`, `selfserve-billing`, `selfserve-trial`, `selfserve-downgrade`, `selfserve-bank`, `selfserve-signup`.
- **Note:** PLAN_ROUTE_FEATURES in PlanRouteGate.tsx must match the server's requireFeature locks; a new locked module needs both.

### Platform billing for schools (invoices, pay links, reminders, collections - school side)

- **App URL:** /billing, /billing/pay/:token, /billing/invoices/:id/print, /billing/demo-checkout
- **API:** `/api/v1/billing/platform, /api/v1/billing/platform-gateway`
- **Backend:** [backend/src/modules/platformBilling/](../backend/src/modules/platformBilling): [platformBilling.routes.ts](../backend/src/modules/platformBilling/platformBilling.routes.ts), [platformBilling.service.ts](../backend/src/modules/platformBilling/platformBilling.service.ts), [platformBilling.payments.ts](../backend/src/modules/platformBilling/platformBilling.payments.ts), [platformBilling.logic.ts](../backend/src/modules/platformBilling/platformBilling.logic.ts), [platformBilling.pdf.ts](../backend/src/modules/platformBilling/platformBilling.pdf.ts), [platformBilling.scheduler.ts](../backend/src/modules/platformBilling/platformBilling.scheduler.ts), [platformBilling.reminders.ts](../backend/src/modules/platformBilling/platformBilling.reminders.ts), [platformBilling.templates.ts](../backend/src/modules/platformBilling/platformBilling.templates.ts)
- **Frontend:** [pages/billing/platform/PlatformBillingPage.tsx](../frontend/src/pages/billing/platform/PlatformBillingPage.tsx), [pages/billing/platform/InvoicePrintView.tsx](../frontend/src/pages/billing/platform/InvoicePrintView.tsx), [pages/billing/platform/PayLinkRedirect.tsx](../frontend/src/pages/billing/platform/PayLinkRedirect.tsx), [pages/billing/platform/PlatformDemoCheckout.tsx](../frontend/src/pages/billing/platform/PlatformDemoCheckout.tsx), [pages/billing/platform/platformBilling.logic.ts](../frontend/src/pages/billing/platform/platformBilling.logic.ts), [api/platformBilling.api.ts](../frontend/src/api/platformBilling.api.ts)
- **DB models:** `InstitutionBillingProfile`, `PlatformInvoice`, `PlatformPayment`, `PlatformPaymentAllocation`, `PlatformReminderLog`
- **Permission key:** `billing`
- **Tests:** [p1-platform-billing.test.ts](../backend/tests/p1-platform-billing.test.ts), [p1-platform-billing-logic.test.ts](../backend/tests/p1-platform-billing-logic.test.ts), [platform-billing-logic.test.ts](../frontend/src/pages/billing/platform/__tests__/platform-billing-logic.test.ts)
- **Feature doc:** [docs/features/P1-platform-billing.md](features/P1-platform-billing.md)
- **Note:** Tenant router uses rights('billing') with POST = approve, plus ADMIN role; scheduler sends reminders and moves access levels.

### Super-admin billing control center (plans, subscriptions, platform invoices, collections, analytics)

- **App URL:** /super-admin/billing, /super-admin/billing/invoices/:id/print, /super-admin/billing/receipt/:paymentId
- **API:** `/api/v1/billing/platform-admin, /api/v1/billing/super-admin`
- **Backend:** [backend/src/modules/platformBilling/](../backend/src/modules/platformBilling): [platformBilling.routes.ts](../backend/src/modules/platformBilling/platformBilling.routes.ts), [platformBilling.collections.ts](../backend/src/modules/platformBilling/platformBilling.collections.ts), [platformBilling.service.ts](../backend/src/modules/platformBilling/platformBilling.service.ts), [billing.routes.ts](../backend/src/modules/billing/billing.routes.ts), [billing.service.ts](../backend/src/modules/billing/billing.service.ts)
- **Frontend:** [pages/superadmin/SubscriptionBillingPortal.tsx](../frontend/src/pages/superadmin/SubscriptionBillingPortal.tsx), [pages/superadmin/billing/PlansTab.tsx](../frontend/src/pages/superadmin/billing/PlansTab.tsx), [pages/superadmin/billing/PlanModals.tsx](../frontend/src/pages/superadmin/billing/PlanModals.tsx), [pages/superadmin/billing/SubscriptionsTab.tsx](../frontend/src/pages/superadmin/billing/SubscriptionsTab.tsx), [pages/superadmin/billing/PlatformInvoicesTab.tsx](../frontend/src/pages/superadmin/billing/PlatformInvoicesTab.tsx), [pages/superadmin/billing/CollectionsTab.tsx](../frontend/src/pages/superadmin/billing/CollectionsTab.tsx), [pages/superadmin/billing/PlatformDashboardTab.tsx](../frontend/src/pages/superadmin/billing/PlatformDashboardTab.tsx), [pages/superadmin/billing/AnalyticsTab.tsx](../frontend/src/pages/superadmin/billing/AnalyticsTab.tsx), [pages/superadmin/billing/PlatformBillingModals.tsx](../frontend/src/pages/superadmin/billing/PlatformBillingModals.tsx)
- **DB models:** `Plan`, `PlanPrice`, `Subscription`, `SubscriptionPayment`, `InstitutionBillingProfile`, `PlatformInvoice`, `PlatformPayment`, `PlatformCollectionActivity`
- **Tests:** [p1-platform-billing.test.ts](../backend/tests/p1-platform-billing.test.ts), [billing-plan-delete.test.ts](../backend/tests/billing-plan-delete.test.ts)
- **Feature doc:** [docs/features/P1-platform-billing.md](features/P1-platform-billing.md)
- **Note:** SUPER_ADMIN only; one portal mixes the old billing module (plans/subscriptions) and the newer platformBilling module (invoices/collections).

### Plan features, entitlements and onboarding checklist

- **App URL:** /settings?tab=plan
- **API:** `/api/v1/saas`
- **Backend:** [backend/src/modules/saas/](../backend/src/modules/saas): [saas.routes.ts](../backend/src/modules/saas/saas.routes.ts), [saas.controller.ts](../backend/src/modules/saas/saas.controller.ts), [entitlements.service.ts](../backend/src/modules/saas/entitlements.service.ts), [entitlements.middleware.ts](../backend/src/modules/saas/entitlements.middleware.ts), [entitlements.logic.ts](../backend/src/modules/saas/entitlements.logic.ts), [onboarding.service.ts](../backend/src/modules/saas/onboarding.service.ts), [onboarding.logic.ts](../backend/src/modules/saas/onboarding.logic.ts), [starterData.service.ts](../backend/src/modules/saas/starterData.service.ts) (opt-in starter classes, frontend pages/onboarding/StarterDataCard.tsx)
- **Frontend:** [pages/settings/tabs/PlanUsageTab.tsx](../frontend/src/pages/settings/tabs/PlanUsageTab.tsx), [components/saas/saas.api.ts](../frontend/src/components/saas/saas.api.ts), [components/saas/OnboardingChecklist.tsx](../frontend/src/components/saas/OnboardingChecklist.tsx), [pages/onboarding/SetupWizard.tsx](../frontend/src/pages/onboarding/SetupWizard.tsx)
- **DB models:** `FeatureFlag`, `PlanFeature`, `InstitutionFeatureOverride`, `OnboardingProgress`
- **Tests:** [saas-logic.test.ts](../backend/tests/saas-logic.test.ts), [saas-partb-logic.test.ts](../backend/tests/saas-partb-logic.test.ts)
- **Note:** requireFeature(flag) fails open (allows the request) if the entitlement lookup errors.

### Usage and cost report (per school and platform-wide)

- **App URL:** /usage, /super-admin/usage
- **API:** `/api/v1/usage`
- **Backend:** [backend/src/modules/usage/](../backend/src/modules/usage): [usage.routes.ts](../backend/src/modules/usage/usage.routes.ts), [usage.service.ts](../backend/src/modules/usage/usage.service.ts), [usage.logic.ts](../backend/src/modules/usage/usage.logic.ts), [usage.controller.ts](../backend/src/modules/usage/usage.controller.ts)
- **Frontend:** [pages/usage/UsageReport.tsx](../frontend/src/pages/usage/UsageReport.tsx), [pages/usage/PlatformUsageReport.tsx](../frontend/src/pages/usage/PlatformUsageReport.tsx), [pages/usage/UsageShared.tsx](../frontend/src/pages/usage/UsageShared.tsx), [pages/usage/usage.api.ts](../frontend/src/pages/usage/usage.api.ts)
- **DB models:** `UsageRecord`
- **Note:** /usage/summary is for SUPER_ADMIN+ADMIN and /usage/platform/summary is SUPER_ADMIN only; no dedicated backend test was found.

### Fee invoices, fee categories, recording payments and receipts (staff side)

- **App URL:** /fees, /fees/types
- **API:** `/api/v1/fees`
- **Backend:** [backend/src/modules/fees/](../backend/src/modules/fees): [fee.routes.ts](../backend/src/modules/fees/fee.routes.ts), [fee.service.ts](../backend/src/modules/fees/fee.service.ts), [fee.controller.ts](../backend/src/modules/fees/fee.controller.ts), [fee.repository.ts](../backend/src/modules/fees/fee.repository.ts), [receipt.service.ts](../backend/src/modules/fees/receipts/receipt.service.ts), [receiptNumber.ts](../backend/src/modules/fees/receipts/receiptNumber.ts)
- **Frontend:** [pages/fees/InvoiceList.tsx](../frontend/src/pages/fees/InvoiceList.tsx), [pages/fees/InvoicesTab.tsx](../frontend/src/pages/fees/InvoicesTab.tsx), [pages/fees/CategoriesTab.tsx](../frontend/src/pages/fees/CategoriesTab.tsx), [pages/fees/CreateInvoiceModal.tsx](../frontend/src/pages/fees/CreateInvoiceModal.tsx), [pages/fees/RecordPaymentModal.tsx](../frontend/src/pages/fees/RecordPaymentModal.tsx), [pages/fees/InvoiceDetailDrawer.tsx](../frontend/src/pages/fees/InvoiceDetailDrawer.tsx), [pages/fees/hooks.ts](../frontend/src/pages/fees/hooks.ts)
- **DB models:** `FeeCategory`, `Invoice`, `InvoiceItem`, `Payment`, `FeeSchedule`
- **Permission key:** `fees`
- **Tests:** [fee-payment-validation.test.ts](../backend/tests/fee-payment-validation.test.ts), [fee-receipt-number.test.ts](../backend/tests/fee-receipt-number.test.ts), [invoiceNumber-tenantTag.test.ts](../backend/tests/invoiceNumber-tenantTag.test.ts), [p0-cash-race.test.ts](../backend/tests/p0-cash-race.test.ts), [t6-fees-permissions.test.ts](../backend/tests/t6-fees-permissions.test.ts)
- **Feature doc:** [docs/features/P2-student-fees.md](features/P2-student-fees.md)
- **Note:** /fees renders MyInvoices for students and guardians and InvoiceList for staff (FeesRoute in App.tsx); student-fees and concessions sub-routers are mounted inside fee.routes.ts.

### Collect fees at the counter (counter payments, refunds, reversals, adjustments)

- **App URL:** /fees/collect
- **API:** `/api/v1/fees`
- **Backend:** [backend/src/modules/fees/student-fees/](../backend/src/modules/fees/student-fees): [studentFees.routes.ts](../backend/src/modules/fees/student-fees/studentFees.routes.ts), [studentFees.counter.ts](../backend/src/modules/fees/student-fees/studentFees.counter.ts), [studentFees.adjust.ts](../backend/src/modules/fees/student-fees/studentFees.adjust.ts), [studentFees.logic.ts](../backend/src/modules/fees/student-fees/studentFees.logic.ts)
- **Frontend:** [pages/fees/collect/CollectFeePage.tsx](../frontend/src/pages/fees/collect/CollectFeePage.tsx), [pages/fees/studentFees/InvoiceAdjustments.tsx](../frontend/src/pages/fees/studentFees/InvoiceAdjustments.tsx), [pages/fees/StudentPicker.tsx](../frontend/src/pages/fees/StudentPicker.tsx)
- **DB models:** `Invoice`, `Payment`, `PaymentReversal`, `FeeRefund`, `FeeAdjustment`
- **Permission key:** `fees`
- **Tests:** [p2-counter-refunds.test.ts](../backend/tests/p2-counter-refunds.test.ts), [p2-routes.test.ts](../backend/tests/p2-routes.test.ts), [p0-cash-race.test.ts](../backend/tests/p0-cash-race.test.ts)
- **Feature doc:** [docs/features/P2-student-fees.md](features/P2-student-fees.md)
- **Note:** Counter payments also create ledger entries through ledger.sources.ts, so changes here can affect ledger totals.

### Monthly fee generation, student fee profiles, late fines and discount requests

- **App URL:** /fees
- **API:** `/api/v1/fees`
- **Backend:** [backend/src/modules/fees/student-fees/](../backend/src/modules/fees/student-fees): [studentFees.monthly.ts](../backend/src/modules/fees/student-fees/studentFees.monthly.ts), [studentFees.profiles.ts](../backend/src/modules/fees/student-fees/studentFees.profiles.ts), [studentFees.fines.ts](../backend/src/modules/fees/student-fees/studentFees.fines.ts), [studentFees.discountRequests.ts](../backend/src/modules/fees/student-fees/studentFees.discountRequests.ts), [studentFees.scheduler.ts](../backend/src/modules/fees/student-fees/studentFees.scheduler.ts), [studentFees.guardianNotify.ts](../backend/src/modules/fees/student-fees/studentFees.guardianNotify.ts)
- **Frontend:** [pages/fees/studentFees/GenerateMonthlyModal.tsx](../frontend/src/pages/fees/studentFees/GenerateMonthlyModal.tsx), [pages/fees/studentFees/FeeProfilesTab.tsx](../frontend/src/pages/fees/studentFees/FeeProfilesTab.tsx), [pages/fees/studentFees/FeeProfileForm.tsx](../frontend/src/pages/fees/studentFees/FeeProfileForm.tsx), [pages/fees/studentFees/StudentFeeProfilePanel.tsx](../frontend/src/pages/fees/studentFees/StudentFeeProfilePanel.tsx), [pages/fees/studentFees/studentFees.api.ts](../frontend/src/pages/fees/studentFees/studentFees.api.ts)
- **DB models:** `StudentFeeProfile`, `InvoicePeriod`, `LateFineRule`, `InvoiceFine`, `FeeDiscountRequest`
- **Permission key:** `fees`
- **Tests:** [p2-monthly-invoices.test.ts](../backend/tests/p2-monthly-invoices.test.ts), [p2-late-fine.test.ts](../backend/tests/p2-late-fine.test.ts), [p2-student-fees-logic.test.ts](../backend/tests/p2-student-fees-logic.test.ts), [p2b-discount-limit.test.ts](../backend/tests/p2b-discount-limit.test.ts), [p2b-guardian-notify.test.ts](../backend/tests/p2b-guardian-notify.test.ts), [studentFees-logic.test.ts](../frontend/src/pages/fees/studentFees/__tests__/studentFees-logic.test.ts)
- **Feature doc:** [docs/features/P2-student-fees.md](features/P2-student-fees.md)
- **Note:** A scheduler auto-generates invoices and applies fines; test fixtures are in backend/tests/helpers/p2-fees-fixtures.ts.

### Fee settings (Settings > Fees: numbering, fines, discount limits, dues rules)

- **App URL:** /settings?tab=fees
- **API:** `/api/v1/fees`
- **Backend:** [backend/src/modules/fees/student-fees/](../backend/src/modules/fees/student-fees): [studentFees.settings.ts](../backend/src/modules/fees/student-fees/studentFees.settings.ts), [studentFees.p2b.logic.ts](../backend/src/modules/fees/student-fees/studentFees.p2b.logic.ts), [studentFees.routes.ts](../backend/src/modules/fees/student-fees/studentFees.routes.ts)
- **Frontend:** [pages/fees/studentFees/FeeSettingsPanel.tsx](../frontend/src/pages/fees/studentFees/FeeSettingsPanel.tsx), [pages/fees/studentFees/FeeSettingsP2b.tsx](../frontend/src/pages/fees/studentFees/FeeSettingsP2b.tsx), [pages/fees/studentFees/feeSettings.logic.ts](../frontend/src/pages/fees/studentFees/feeSettings.logic.ts), [pages/settings/Settings.tsx](../frontend/src/pages/settings/Settings.tsx)
- **DB models:** `StudentFeeSettings`, `FeeDuesSettings`
- **Permission key:** `fees`
- **Tests:** [p2b-fee-settings-logic.test.ts](../backend/tests/p2b-fee-settings-logic.test.ts), [feeSettings-logic.test.ts](../frontend/src/pages/fees/studentFees/__tests__/feeSettings-logic.test.ts)
- **Feature doc:** [docs/features/P2-student-fees.md](features/P2-student-fees.md)
- **Note:** /fees/dues/settings redirects to /settings?tab=fees&section=dues; only ADMIN or SUPER_ADMIN can edit.

### Fee concessions and scholarships

- **App URL:** /fees
- **API:** `/api/v1/fees/concessions`
- **Backend:** [backend/src/modules/fees/concessions/](../backend/src/modules/fees/concessions): [concession.routes.ts](../backend/src/modules/fees/concessions/concession.routes.ts), [concession.service.ts](../backend/src/modules/fees/concessions/concession.service.ts), [concession.calc.ts](../backend/src/modules/fees/concessions/concession.calc.ts), [concession.repository.ts](../backend/src/modules/fees/concessions/concession.repository.ts)
- **Frontend:** [pages/fees/ConcessionsTab.tsx](../frontend/src/pages/fees/ConcessionsTab.tsx), [pages/fees/ConcessionModals.tsx](../frontend/src/pages/fees/ConcessionModals.tsx), [pages/fees/StudentConcessionPreview.tsx](../frontend/src/pages/fees/StudentConcessionPreview.tsx), [pages/fees/concessionUtils.ts](../frontend/src/pages/fees/concessionUtils.ts)
- **DB models:** `Concession`, `StudentConcession`
- **Permission key:** `fees`
- **Tests:** [fee-concessions.test.ts](../backend/tests/fee-concessions.test.ts)
- **Note:** SUPER_ADMIN and ADMIN can manage; ACCOUNTANT can only read.

### Bulk invoicing wizard (invoice a whole class at once)

- **App URL:** /fees
- **API:** `/api/v1/fees`
- **Backend:** [backend/src/modules/fees/bulk/](../backend/src/modules/fees/bulk): [bulk.service.ts](../backend/src/modules/fees/bulk/bulk.service.ts), [bulk.keys.ts](../backend/src/modules/fees/bulk/bulk.keys.ts), [bulk.dto.ts](../backend/src/modules/fees/bulk/bulk.dto.ts), [fee.routes.ts](../backend/src/modules/fees/fee.routes.ts)
- **Frontend:** [pages/fees/BulkInvoiceWizard.tsx](../frontend/src/pages/fees/BulkInvoiceWizard.tsx)
- **DB models:** `InvoiceBatch`, `Invoice`, `InvoiceItem`
- **Permission key:** `fees`
- **Tests:** [fee-bulk-invoicing.test.ts](../backend/tests/fee-bulk-invoicing.test.ts)
- **Note:** Idempotency keys in bulk.keys.ts stop the same batch being invoiced twice.

### Online fee payment by parents (bKash, Nagad, SSLCommerz) and reconciliation

- **App URL:** /fees (student/guardian), /fees/demo-checkout
- **API:** `/api/v1/fees/gateway (and /api/v1/fees/gateway/family)`
- **Backend:** [backend/src/modules/fees/](../backend/src/modules/fees): [feeGateway.routes.ts](../backend/src/modules/fees/online/feeGateway.routes.ts), [onlinePayment.service.ts](../backend/src/modules/fees/online/onlinePayment.service.ts), [bkash.adapter.ts](../backend/src/modules/fees/gateways/bkash.adapter.ts), [nagad.adapter.ts](../backend/src/modules/fees/gateways/nagad.adapter.ts), [sslcommerz.adapter.ts](../backend/src/modules/fees/gateways/sslcommerz.adapter.ts), [verify.ts](../backend/src/modules/fees/gateways/verify.ts), [config.ts](../backend/src/modules/fees/gateways/config.ts), [reconciliation.service.ts](../backend/src/modules/fees/reconciliation/reconciliation.service.ts)
- **Frontend:** [pages/fees/MyInvoices.tsx](../frontend/src/pages/fees/MyInvoices.tsx), [pages/fees/PayOnlineModal.tsx](../frontend/src/pages/fees/PayOnlineModal.tsx), [pages/fees/PaymentReturnBanner.tsx](../frontend/src/pages/fees/PaymentReturnBanner.tsx), [pages/fees/DemoCheckout.tsx](../frontend/src/pages/fees/DemoCheckout.tsx), [pages/fees/ReconciliationTab.tsx](../frontend/src/pages/fees/ReconciliationTab.tsx), [pages/fees/ChildSwitcher.tsx](../frontend/src/pages/fees/ChildSwitcher.tsx)
- **DB models:** `FeePaymentTransaction`, `Payment`, `Invoice`, `FamilyPayment`, `FamilyPaymentAllocation`
- **Tests:** [fee-gateways.test.ts](../backend/tests/fee-gateways.test.ts), [family.test.ts](../backend/tests/family.test.ts)
- **Note:** Gateway routers are mounted before /api/v1/fees in app.ts (order matters); the family pay-all router lives in the families module.

### Parent bKash / Nagad TrxID payments to the school (P1b)

- **App URL:** /fees (parent: "Paid by bKash / Nagad" on each invoice); /fees → tab "bKash / Nagad TrxIDs" (staff)
- **API:** `/api/v1/fees/manual` (settings, submissions, submissions/mine, :id/approve, :id/reject)
- **Backend:** [backend/src/modules/fees/manual/](../backend/src/modules/fees/manual): [manualFee.routes.ts](../backend/src/modules/fees/manual/manualFee.routes.ts), [manualFee.service.ts](../backend/src/modules/fees/manual/manualFee.service.ts), [manualFee.dto.ts](../backend/src/modules/fees/manual/manualFee.dto.ts); mounted in [fee.routes.ts](../backend/src/modules/fees/fee.routes.ts)
- **Frontend:** [pages/fees/manualPay/](../frontend/src/pages/fees/manualPay): [SubmitTrxIdModal.tsx](../frontend/src/pages/fees/manualPay/SubmitTrxIdModal.tsx), [MyTrxSubmissions.tsx](../frontend/src/pages/fees/manualPay/MyTrxSubmissions.tsx), [TrxApprovalsTab.tsx](../frontend/src/pages/fees/manualPay/TrxApprovalsTab.tsx), [feeManualPay.api.ts](../frontend/src/pages/fees/manualPay/feeManualPay.api.ts); Bangla in [bn.feeManualPay.ts](../frontend/src/i18n/bn.feeManualPay.ts)
- **Receipt + TrxID check:** [trxFormat.ts](../backend/src/modules/fees/manual/trxFormat.ts) (backend), [trxFormat.ts](../frontend/src/pages/fees/manualPay/trxFormat.ts), [CheckTrxChip.tsx](../frontend/src/pages/fees/manualPay/CheckTrxChip.tsx), [ReceiptThumb.tsx](../frontend/src/pages/fees/manualPay/ReceiptThumb.tsx); file purpose `fee_receipt` in [files.logic.ts](../backend/src/modules/files/files.logic.ts); doc [features/trx-receipt.md](features/trx-receipt.md)
- **DB models:** `FeeManualPaySettings`, `StudentFeeSubmission` (creates a `Payment` on approve; `screenshotFileId`, `formatWarning`)
- **Permission:** `fees` → approve (Collect payments) for approve/reject; ADMIN for the receiving numbers
- **Tests:** [p1b-fee-trx-submissions.test.ts](../backend/tests/p1b-fee-trx-submissions.test.ts), [trx-receipt.test.ts](../backend/tests/trx-receipt.test.ts)
- **Feature doc:** [features/P1b-fee-trx-submissions.md](features/P1b-fee-trx-submissions.md)
- **TrxID reuse guard (money-fixes):** [trxReuse.ts](../backend/src/modules/fees/manual/trxReuse.ts) (one wallet TrxID = one payment per school; advisory lock via `lockKeyTx` in [advisoryLock.ts](../backend/src/utils/advisoryLock.ts)); tests [money-fixes.test.ts](../backend/tests/money-fixes.test.ts); doc [features/money-fixes.md](features/money-fixes.md)
- **Note:** Not the same as platform billing's manual pay (schools paying PeopleNIT, `ManualPaymentSubmission`).

### Fee transaction logs and class fee setup

- **App URL:** /fees/assign-classes, /fees/transactions
- **API:** `/api/v1/fee-setup`
- **Backend:** [backend/src/modules/fee-setup/](../backend/src/modules/fee-setup): [fee-setup.routes.ts](../backend/src/modules/fee-setup/fee-setup.routes.ts), [fee-setup.service.ts](../backend/src/modules/fee-setup/fee-setup.service.ts)
- **Frontend:** [pages/fees/AssignFeesClasses.tsx](../frontend/src/pages/fees/AssignFeesClasses.tsx), [pages/fees/FeesTransactionLogs.tsx](../frontend/src/pages/fees/FeesTransactionLogs.tsx)
- **DB models:** `ClassFee`, `Payment`
- **Permission key:** `fees`
- **Tests:** [fee-setup-website-system.test.ts](../backend/tests/fee-setup-website-system.test.ts)
- **Note:** A separate older module from fees/; it uses /fee-setup/class-fees and /fee-setup/payments.

### Overdue fee reminders (automatic overdue marking and notices)

- **API:** `(scheduler, no route)`
- **Backend:** [backend/src/modules/fees/overdue/](../backend/src/modules/fees/overdue): [overdue.service.ts](../backend/src/modules/fees/overdue/overdue.service.ts), [overdue.scheduler.ts](../backend/src/modules/fees/overdue/overdue.scheduler.ts)
- **DB models:** `Invoice`
- **Tests:** [p0-fee-reminder.test.ts](../backend/tests/p0-fee-reminder.test.ts), [reminder-notifications.test.ts](../backend/tests/reminder-notifications.test.ts)
- **Feature doc:** [docs/features/P0-fixes.md](features/P0-fixes.md)
- **Note:** Runs as a background job; it overlaps with the fee-dues reminders in fee-dues/reminders.service.ts.

### Fee dues, defaulters, due reminders and fee reports

- **App URL:** /fees/dues, /fees/reports
- **API:** `/api/v1/fee-dues`
- **Backend:** [backend/src/modules/fee-dues/](../backend/src/modules/fee-dues): [dues.routes.ts](../backend/src/modules/fee-dues/dues.routes.ts), [dues.service.ts](../backend/src/modules/fee-dues/dues.service.ts), [dues.logic.ts](../backend/src/modules/fee-dues/dues.logic.ts), [dues.sql.ts](../backend/src/modules/fee-dues/dues.sql.ts), [reminders.service.ts](../backend/src/modules/fee-dues/reminders.service.ts), [reports.service.ts](../backend/src/modules/fee-dues/reports.service.ts), [export.ts](../backend/src/modules/fee-dues/export.ts), [dues.scheduler.ts](../backend/src/modules/fee-dues/dues.scheduler.ts)
- **Frontend:** [pages/fees/dues/DuesPage.tsx](../frontend/src/pages/fees/dues/DuesPage.tsx), [pages/fees/dues/DuesGridTab.tsx](../frontend/src/pages/fees/dues/DuesGridTab.tsx), [pages/fees/dues/DefaultersTab.tsx](../frontend/src/pages/fees/dues/DefaultersTab.tsx), [pages/fees/dues/ReminderModal.tsx](../frontend/src/pages/fees/dues/ReminderModal.tsx), [pages/fees/dues/StudentLedgerDrawer.tsx](../frontend/src/pages/fees/dues/StudentLedgerDrawer.tsx), [pages/fees/dues/FeeReportsPage.tsx](../frontend/src/pages/fees/dues/FeeReportsPage.tsx), [pages/fees/dues/DuesWidget.tsx](../frontend/src/pages/fees/dues/DuesWidget.tsx), [pages/fees/dues/dues.api.ts](../frontend/src/pages/fees/dues/dues.api.ts)
- **DB models:** `StudentFeeStatus`, `FeeDuesSettings`, `FeeDuesReminderLog`, `Invoice`
- **Permission key:** `feeDues`
- **Tests:** [p4-dues.test.ts](../backend/tests/p4-dues.test.ts), [p4-dues-logic.test.ts](../backend/tests/p4-dues-logic.test.ts), [dues-logic.test.ts](../frontend/src/pages/fees/dues/__tests__/dues-logic.test.ts)
- **Feature doc:** [docs/features/P4-dues-reports.md](features/P4-dues-reports.md)
- **Note:** dues.sql.ts uses raw SQL, so check it when Invoice columns change.

### Student fee restriction (FEE_RESTRICTED: blocks portal login, results and ID cards when fees are unpaid)

- **App URL:** /fees/dues (Restricted tab), /settings?tab=fees&section=dues
- **API:** `/api/v1/fee-dues (manage); enforced in /api/v1/auth, /api/v1/results, /api/v1/id-cards`
- **Backend:** [backend/src/modules/fee-dues/](../backend/src/modules/fee-dues): [restriction.middleware.ts](../backend/src/modules/fee-dues/restriction.middleware.ts), [restriction.service.ts](../backend/src/modules/fee-dues/restriction.service.ts), [auth.service.ts](../backend/src/modules/auth/auth.service.ts), [results.routes.ts](../backend/src/modules/results/results.routes.ts), [idcard.routes.ts](../backend/src/modules/idcards/idcard.routes.ts), [AppError.ts](../backend/src/utils/AppError.ts)
- **Frontend:** [pages/fees/dues/RestrictedTab.tsx](../frontend/src/pages/fees/dues/RestrictedTab.tsx), [pages/fees/dues/FeeRestrictedNotice.tsx](../frontend/src/pages/fees/dues/FeeRestrictedNotice.tsx), [pages/fees/dues/DuesSettingsPage.tsx](../frontend/src/pages/fees/dues/DuesSettingsPage.tsx)
- **DB models:** `StudentFeeStatus`, `FeeDuesSettings`
- **Permission key:** `feeDues`
- **Tests:** [p4-dues.test.ts](../backend/tests/p4-dues.test.ts), [p4-dues-logic.test.ts](../backend/tests/p4-dues-logic.test.ts)
- **Feature doc:** [docs/features/P4-dues-reports.md](features/P4-dues-reports.md)
- **Note:** Cross-module: assertPortalLoginAllowed is called from auth login and requireFeeClearance guards results and id-cards routes.

### File storage, uploads and record documents (T16)

- **App URL:** student profile → Documents, Manage Teacher / Staff → Documents, every upload field
- **API:** `/api/v1/files`
- **Backend:** [backend/src/modules/files/](../backend/src/modules/files): [files.routes.ts](../backend/src/modules/files/files.routes.ts), [files.service.ts](../backend/src/modules/files/files.service.ts), [files.logic.ts](../backend/src/modules/files/files.logic.ts), [files.dto.ts](../backend/src/modules/files/files.dto.ts), [files.scheduler.ts](../backend/src/modules/files/files.scheduler.ts), [storage/index.ts](../backend/src/modules/files/storage/index.ts), [storage/local.provider.ts](../backend/src/modules/files/storage/local.provider.ts), [storage/s3.provider.ts](../backend/src/modules/files/storage/s3.provider.ts), [storage/storage.types.ts](../backend/src/modules/files/storage/storage.types.ts)
- **Frontend:** [components/common/DocumentsPanel.tsx](../frontend/src/components/common/DocumentsPanel.tsx), [components/common/FileUpload.tsx](../frontend/src/components/common/FileUpload.tsx), [components/common/FileUrlField.tsx](../frontend/src/components/common/FileUrlField.tsx), [components/common/AuthedImage.tsx](../frontend/src/components/common/AuthedImage.tsx), [components/common/FileLink.tsx](../frontend/src/components/common/FileLink.tsx), [hooks/useFileUpload.ts](../frontend/src/hooks/useFileUpload.ts), [hooks/useAuthedFileUrl.ts](../frontend/src/hooks/useAuthedFileUrl.ts), [api/files.api.ts](../frontend/src/api/files.api.ts), [lib/files.logic.ts](../frontend/src/lib/files.logic.ts), [lib/imageCompress.ts](../frontend/src/lib/imageCompress.ts), [lib/imageCompress.core.ts](../frontend/src/lib/imageCompress.core.ts), [lib/imageCompress.worker.ts](../frontend/src/lib/imageCompress.worker.ts), [i18n/bn.files.ts](../frontend/src/i18n/bn.files.ts)
- **DB models:** `FileObject` (enums `FileVisibility`, `FileStatus`)
- **Tests:** [t16-files.test.ts](../backend/tests/t16-files.test.ts), [t16-files-logic.test.ts](../backend/tests/t16-files-logic.test.ts), [frontend lib/__tests__/files-logic.test.ts](../frontend/src/lib/__tests__/files-logic.test.ts)
- **Feature doc:** [docs/features/T16-file-storage.md](features/T16-file-storage.md)
- **Note:** Business code calls `getStorage()` only, never a provider. No module switch (storage is core); upload rights follow the feature of the purpose (files.logic.ts `PURPOSE_RULES`). Storage quota is the `storage_mb` limit in modules/saas.

### General ledger, cash book and income vs expense

- **App URL:** /ledger
- **API:** `/api/v1/ledger`
- **Backend:** [backend/src/modules/ledger/](../backend/src/modules/ledger): [ledger.routes.ts](../backend/src/modules/ledger/ledger.routes.ts), [ledger.service.ts](../backend/src/modules/ledger/ledger.service.ts), [ledger.logic.ts](../backend/src/modules/ledger/ledger.logic.ts), [ledger.sources.ts](../backend/src/modules/ledger/ledger.sources.ts), [ledger.export.ts](../backend/src/modules/ledger/ledger.export.ts), [ledger.controller.ts](../backend/src/modules/ledger/ledger.controller.ts)
- **Frontend:** [pages/ledger/LedgerPage.tsx](../frontend/src/pages/ledger/LedgerPage.tsx), [pages/ledger/tabs/OverviewTab.tsx](../frontend/src/pages/ledger/tabs/OverviewTab.tsx), [pages/ledger/tabs/EntriesTab.tsx](../frontend/src/pages/ledger/tabs/EntriesTab.tsx), [pages/ledger/tabs/ReportsTab.tsx](../frontend/src/pages/ledger/tabs/ReportsTab.tsx), [pages/ledger/tabs/SetupTabs.tsx](../frontend/src/pages/ledger/tabs/SetupTabs.tsx), [pages/ledger/LedgerWidget.tsx](../frontend/src/pages/ledger/LedgerWidget.tsx), [pages/ledger/ledger.api.ts](../frontend/src/pages/ledger/ledger.api.ts)
- **DB models:** `LedgerAccount`, `LedgerCategory`, `LedgerEntry`, `LedgerSettings`
- **Tests:** [t8-ledger.test.ts](../backend/tests/t8-ledger.test.ts), [t8-ledger-logic.test.ts](../backend/tests/t8-ledger-logic.test.ts)
- **Feature doc:** [docs/features/T8-ledger.md](features/T8-ledger.md)
- **Note:** ledger.sources.ts pulls fee payments, payroll, donations and so on into the ledger; it has no requireModule and no rights() key, only role checks.

### Donations, funds, campaigns, pledges and payouts (Islamic: zakat/sadaqah)

- **App URL:** /donations, /donations/mine, /donations/receipt/:id
- **API:** `/api/v1/donations`
- **Backend:** [backend/src/modules/donations/](../backend/src/modules/donations): [donations.routes.ts](../backend/src/modules/donations/donations.routes.ts), [donations.service.ts](../backend/src/modules/donations/donations.service.ts), [donations.logic.ts](../backend/src/modules/donations/donations.logic.ts), [donations.public.service.ts](../backend/src/modules/donations/donations.public.service.ts), [donations.controller.ts](../backend/src/modules/donations/donations.controller.ts)
- **Frontend:** [pages/donations/DonationsPage.tsx](../frontend/src/pages/donations/DonationsPage.tsx), [pages/donations/tabs/OverviewTab.tsx](../frontend/src/pages/donations/tabs/OverviewTab.tsx), [pages/donations/tabs/RecordsTab.tsx](../frontend/src/pages/donations/tabs/RecordsTab.tsx), [pages/donations/tabs/PledgesPayoutsTabs.tsx](../frontend/src/pages/donations/tabs/PledgesPayoutsTabs.tsx), [pages/donations/tabs/SetupTabs.tsx](../frontend/src/pages/donations/tabs/SetupTabs.tsx), [pages/donations/MyDonations.tsx](../frontend/src/pages/donations/MyDonations.tsx), [pages/donations/DonationReceipt.tsx](../frontend/src/pages/donations/DonationReceipt.tsx), [pages/donations/donations.api.ts](../frontend/src/pages/donations/donations.api.ts)
- **DB models:** `DonationFund`, `Donor`, `DonationCampaign`, `Donation`, `RecurringDonation`, `DonationDisbursement`
- **Module switch:** `islamic.donations`
- **Permission key:** `donations`
- **Tests:** [donations.test.ts](../backend/tests/donations.test.ts), [donations-logic.test.ts](../backend/tests/donations-logic.test.ts), [module-switches.test.ts](../backend/tests/module-switches.test.ts)
- **Feature doc:** [docs/features/T1-donations.md](features/T1-donations.md)
- **Note:** Hidden unless Settings > Modules turns on islamic.donations (modules.registry.ts).

### Payroll salary components (allowances and deductions per staff member)

- **App URL:** /hr
- **API:** `/api/v1/payroll-components`
- **Backend:** [backend/src/modules/payroll-components/](../backend/src/modules/payroll-components): [payroll-components.routes.ts](../backend/src/modules/payroll-components/payroll-components.routes.ts), [payroll-components.service.ts](../backend/src/modules/payroll-components/payroll-components.service.ts), [payroll.logic.ts](../backend/src/modules/payroll-components/payroll.logic.ts), [payroll-components.repository.ts](../backend/src/modules/payroll-components/payroll-components.repository.ts)
- **Frontend:** [pages/hr/SalaryComponentsTab.tsx](../frontend/src/pages/hr/SalaryComponentsTab.tsx), [pages/hr/StaffComponentsDrawer.tsx](../frontend/src/pages/hr/StaffComponentsDrawer.tsx), [pages/hr/hr.queries.ts](../frontend/src/pages/hr/hr.queries.ts)
- **DB models:** `SalaryComponent`, `StaffSalaryComponent`, `PayrollRecord`
- **Tests:** [attendance-qr-payroll-logic.test.ts](../backend/tests/attendance-qr-payroll-logic.test.ts)
- **Note:** The UI lives in the HR pages; actual pay runs (PayrollRecord) are in the hr module under the rights('staff') key.

### SMS credits wallet, credit packs, purchases, sender IDs and delivery reports

- **App URL:** /sms, /sms/receipt/:id, /super-admin/sms
- **API:** `/api/v1/sms-credits (+ /admin, /gateway, /dlr)`
- **Backend:** [backend/src/modules/sms-credits/](../backend/src/modules/sms-credits): [smsCredits.routes.ts](../backend/src/modules/sms-credits/smsCredits.routes.ts), [smsCredits.service.ts](../backend/src/modules/sms-credits/smsCredits.service.ts), [smsWallet.service.ts](../backend/src/modules/sms-credits/smsWallet.service.ts), [smsCredits.payments.ts](../backend/src/modules/sms-credits/smsCredits.payments.ts), [smsCredits.delivery.ts](../backend/src/modules/sms-credits/smsCredits.delivery.ts), [smsCredits.logic.ts](../backend/src/modules/sms-credits/smsCredits.logic.ts), [smsCredits.scheduler.ts](../backend/src/modules/sms-credits/smsCredits.scheduler.ts)
- **Frontend:** [pages/sms/SmsCreditsPage.tsx](../frontend/src/pages/sms/SmsCreditsPage.tsx), [pages/sms/SuperAdminSmsPage.tsx](../frontend/src/pages/sms/SuperAdminSmsPage.tsx), [pages/sms/SmsLogTable.tsx](../frontend/src/pages/sms/SmsLogTable.tsx), [pages/sms/SmsReceipt.tsx](../frontend/src/pages/sms/SmsReceipt.tsx), [pages/sms/SmsDemoCheckout.tsx](../frontend/src/pages/sms/SmsDemoCheckout.tsx), [pages/sms/sms.api.ts](../frontend/src/pages/sms/sms.api.ts)
- **DB models:** `SmsWallet`, `SmsCreditLedger`, `SmsMessage`, `SmsSenderIdRequest`, `SmsCreditPack`, `SmsCreditPurchase`
- **Permission key:** `smsCredits`
- **Tests:** [p5-sms-credits.test.ts](../backend/tests/p5-sms-credits.test.ts), [p5-sms-providers.test.ts](../backend/tests/p5-sms-providers.test.ts), [p0-sms.test.ts](../backend/tests/p0-sms.test.ts), [sms-logic.test.ts](../frontend/src/pages/sms/__tests__/sms-logic.test.ts)
- **Feature doc:** [docs/features/P5-sms-credits.md](features/P5-sms-credits.md)
- **Note:** Every SMS sent by any module debits this wallet; the admin router is SUPER_ADMIN only, and the gateway and dlr routers are public callbacks. On-demand batches (parent loop): [smsCapacity.ts](../backend/src/modules/sms-credits/smsCapacity.ts) (plan + credits check), [schoolSmsBatch.ts](../backend/src/modules/sms-credits/schoolSmsBatch.ts) + [schoolSmsBatch.logic.ts](../backend/src/modules/sms-credits/schoolSmsBatch.logic.ts) (honest counts, never re-texts; test [mobilenav-sms-batch.test.ts](../backend/tests/mobilenav-sms-batch.test.ts)).

### Print designs (invoice and receipt templates, PDF, bulk print, export)

- **App URL:** /settings?tab=print
- **API:** `/api/v1/print-templates`
- **Backend:** [backend/src/modules/print-templates/](../backend/src/modules/print-templates): [printTemplate.routes.ts](../backend/src/modules/print-templates/printTemplate.routes.ts), [printTemplate.service.ts](../backend/src/modules/print-templates/printTemplate.service.ts), [printTemplate.settings.ts](../backend/src/modules/print-templates/printTemplate.settings.ts), [printDocument.pdf.ts](../backend/src/modules/print-templates/printDocument.pdf.ts), [printData.service.ts](../backend/src/modules/print-templates/printData.service.ts), [invoiceExport.ts](../backend/src/modules/print-templates/invoiceExport.ts)
- **Frontend:** [pages/settings/print/PrintDesignsTab.tsx](../frontend/src/pages/settings/print/PrintDesignsTab.tsx), [pages/settings/print/DocPreview.tsx](../frontend/src/pages/settings/print/DocPreview.tsx), [pages/settings/print/printDesign.logic.ts](../frontend/src/pages/settings/print/printDesign.logic.ts), [pages/settings/print/printTemplates.api.ts](../frontend/src/pages/settings/print/printTemplates.api.ts), [pages/fees/PrintDocuments.tsx](../frontend/src/pages/fees/PrintDocuments.tsx)
- **DB models:** `PrintTemplate`
- **Permission key:** `printDesigns`
- **Tests:** [p3-print-logic.test.ts](../backend/tests/p3-print-logic.test.ts), [p3-print-routes.test.ts](../backend/tests/p3-print-routes.test.ts), [print-design-logic.test.ts](../frontend/src/pages/settings/print/__tests__/print-design-logic.test.ts)
- **Feature doc:** [docs/features/P3-print-designer.md](features/P3-print-designer.md)
- **Note:** The frontend printDesign.logic.ts mirrors the backend printTemplate.settings.ts, so change both together.

## Academics

### Classes, sections, mediums, streams, shifts, semesters (academic setup)

- **App URL:** /academics/classes, /academics/sections, /academics/mediums, /academics/streams, /academics/shifts, /academics/semesters
- **API:** `/api/v1/academics`
- **Backend:** [backend/src/modules/academics/](../backend/src/modules/academics): [academics.routes.ts](../backend/src/modules/academics/academics.routes.ts), [academics.service.ts](../backend/src/modules/academics/academics.service.ts), [academics.controller.ts](../backend/src/modules/academics/academics.controller.ts), [academics.dto.ts](../backend/src/modules/academics/academics.dto.ts)
- **Frontend:** [pages/academics/Classes.tsx](../frontend/src/pages/academics/Classes.tsx), [pages/academics/Sections.tsx](../frontend/src/pages/academics/Sections.tsx), [pages/academics/Medium.tsx](../frontend/src/pages/academics/Medium.tsx), [pages/academics/Stream.tsx](../frontend/src/pages/academics/Stream.tsx), [pages/academics/Shift.tsx](../frontend/src/pages/academics/Shift.tsx), [pages/academics/Semester.tsx](../frontend/src/pages/academics/Semester.tsx)
- **DB models:** `Class`, `Section`, `Medium`, `Stream`, `Shift`, `Semester`, `StudentCategory`, `Branch`
- **Tests:** [academics.test.ts](../backend/tests/academics.test.ts)
- **Note:** Role-guarded only (no T6 rights key); also serves /student-categories used by student forms.

### Assign class teacher / assign students to class

- **App URL:** /academics/assign-class-teacher, /academics/assign-student-class
- **API:** `/api/v1/academics`
- **Backend:** [backend/src/modules/academics/](../backend/src/modules/academics): [academics.routes.ts](../backend/src/modules/academics/academics.routes.ts), [academics.service.ts](../backend/src/modules/academics/academics.service.ts), [academics.repository.ts](../backend/src/modules/academics/academics.repository.ts)
- **Frontend:** [pages/academics/AssignClassTeacher.tsx](../frontend/src/pages/academics/AssignClassTeacher.tsx), [pages/academics/AssignStudentClass.tsx](../frontend/src/pages/academics/AssignStudentClass.tsx)
- **DB models:** `Class`, `Section`, `Teacher`, `Student`
- **Tests:** [academics.test.ts](../backend/tests/academics.test.ts)
- **Note:** Writes Student class/section and Section teacher; attendance teacher assignment is separate (attendance /assign-teacher).

### Subjects catalogue and subject offerings per class

- **App URL:** /academics/subjects
- **API:** `/api/v1/curriculum`
- **Backend:** [backend/src/modules/curriculum/](../backend/src/modules/curriculum): [curriculum.routes.ts](../backend/src/modules/curriculum/curriculum.routes.ts), [curriculum.service.ts](../backend/src/modules/curriculum/curriculum.service.ts), [curriculum.controller.ts](../backend/src/modules/curriculum/curriculum.controller.ts)
- **Frontend:** [pages/academics/Subjects.tsx](../frontend/src/pages/academics/Subjects.tsx)
- **DB models:** `Subject`, `SubjectOffering`
- **Note:** Subject list endpoint (/curriculum/subjects/catalog) is also consumed by exams, results and subject-attendance pages.

### Session years (academic years) and year events

- **App URL:** /academics/session-years
- **API:** `/api/v1/session-years`
- **Backend:** [backend/src/modules/session-years/](../backend/src/modules/session-years): [session-year.routes.ts](../backend/src/modules/session-years/session-year.routes.ts), [session-year.service.ts](../backend/src/modules/session-years/session-year.service.ts), [session-year.controller.ts](../backend/src/modules/session-years/session-year.controller.ts)
- **Frontend:** [pages/academics/SessionYears.tsx](../frontend/src/pages/academics/SessionYears.tsx)
- **DB models:** `AcademicYear`, `Event`, `Student`
- **Tests:** [session-year-events.test.ts](../backend/tests/session-year-events.test.ts)
- **Note:** AcademicYear is referenced by exams, results, promotion and character; changing the current year affects all of them.

### Create and publish exams

- **App URL:** /exams
- **API:** `/api/v1/exams`
- **Backend:** [backend/src/modules/exams/](../backend/src/modules/exams): [exams.routes.ts](../backend/src/modules/exams/exams.routes.ts), [exams.service.ts](../backend/src/modules/exams/exams.service.ts), [exams.controller.ts](../backend/src/modules/exams/exams.controller.ts), [exams.dto.ts](../backend/src/modules/exams/exams.dto.ts)
- **Frontend:** [pages/exams/ManageExam.tsx](../frontend/src/pages/exams/ManageExam.tsx)
- **DB models:** `Exam`, `AcademicYear`, `Class`, `Semester`
- **Permission key:** `exams`
- **Tests:** [exams.dto.test.ts](../backend/tests/exams.dto.test.ts), [grading-promotion-exams-logic.test.ts](../backend/tests/grading-promotion-exams-logic.test.ts)
- **Note:** PATCH /:id/publish maps to exams 'approve' right (Publish); writes also require ADMIN role. Parent loop: GET/POST /:id/notify-results (same 'approve' right) preview and send "results are out" to families after publishing; prompt in [components/parentLoop/ParentLoopPrompts.tsx](../frontend/src/components/parentLoop/ParentLoopPrompts.tsx); tests [mobilenav-parent-loop.test.ts](../backend/tests/mobilenav-parent-loop.test.ts); doc [mobile-nav-parent-loop.md](features/mobile-nav-parent-loop.md).

### Exam timetable (exam routine)

- **App URL:** /exams/timetable
- **API:** `/api/v1/exams/timetable`
- **Backend:** [backend/src/modules/exams/](../backend/src/modules/exams): [exams.routes.ts](../backend/src/modules/exams/exams.routes.ts), [exams.service.ts](../backend/src/modules/exams/exams.service.ts)
- **Frontend:** [pages/exams/ExamTimetable.tsx](../frontend/src/pages/exams/ExamTimetable.tsx)
- **DB models:** `ExamTimetable`, `Exam`, `Subject`
- **Permission key:** `exams`
- **Tests:** [exams.dto.test.ts](../backend/tests/exams.dto.test.ts)
- **Note:** Separate from the class timetable (timetables module); static /timetable routes must stay before /:id.

### Admit cards and seat plans (exam rooms, seat assignment, door sheets, QR verify)

- **App URL:** /exams/admit-cards, /exams/seat-plan, /verify/admit/:token (public)
- **API:** `/api/v1/admit-cards` (public: `GET /api/v1/admit-cards/verify/:token`)
- **Backend:** [backend/src/modules/admit-cards/](../backend/src/modules/admit-cards): [admitCard.routes.ts](../backend/src/modules/admit-cards/admitCard.routes.ts), [admitCard.public.routes.ts](../backend/src/modules/admit-cards/admitCard.public.routes.ts), [admitCard.token.ts](../backend/src/modules/admit-cards/admitCard.token.ts), [admitCard.controller.ts](../backend/src/modules/admit-cards/admitCard.controller.ts), [admitCard.service.ts](../backend/src/modules/admit-cards/admitCard.service.ts), [admitCard.dto.ts](../backend/src/modules/admit-cards/admitCard.dto.ts), [admitCard.pdf.ts](../backend/src/modules/admit-cards/admitCard.pdf.ts), [admitCard.labels.ts](../backend/src/modules/admit-cards/admitCard.labels.ts) (English/Bangla card labels), [seatPlan.logic.ts](../backend/src/modules/admit-cards/seatPlan.logic.ts) (pure seat assignment)
- **Frontend:** [pages/exams/AdmitCards.tsx](../frontend/src/pages/exams/AdmitCards.tsx), [pages/exams/SeatPlan.tsx](../frontend/src/pages/exams/SeatPlan.tsx), [pages/exams/admitCards.api.ts](../frontend/src/pages/exams/admitCards.api.ts), [pages/exams/VerifyAdmitCard.tsx](../frontend/src/pages/exams/VerifyAdmitCard.tsx), [i18n/bn.admitcard.ts](../frontend/src/i18n/bn.admitcard.ts)
- **DB models:** `ExamRoom`, `SeatPlan`, `SeatAssignment` (new); reads `Exam`, `ExamTimetable`, `Student`, `FeeDuesSettings`
- **Permission key:** `admitCards` (module `admit_cards`, plan feature `exams`)
- **Tests:** [admitcard-logic.test.ts](../backend/tests/admitcard-logic.test.ts), [admitcard-api.test.ts](../backend/tests/admitcard-api.test.ts), [admitcard-verify.test.ts](../backend/tests/admitcard-verify.test.ts)
- **Note:** Doc [F-admit-cards-seat-plans.md](features/F-admit-cards-seat-plans.md). The routine on the card comes from the exam timetable; unpaid-fee blocking reuses fee-dues `checkFeature(..., 'ADMIT_CARD')`.

### Exam result overview (class results by exam)

- **App URL:** /exams/result
- **API:** `/api/v1/exams`
- **Backend:** [backend/src/modules/exams/](../backend/src/modules/exams): [exams.routes.ts](../backend/src/modules/exams/exams.routes.ts), [exams.service.ts](../backend/src/modules/exams/exams.service.ts)
- **Frontend:** [pages/exams/ExamResult.tsx](../frontend/src/pages/exams/ExamResult.tsx)
- **DB models:** `ExamResult`, `Exam`, `Student`
- **Permission key:** `exams`
- **Tests:** [exams.dto.test.ts](../backend/tests/exams.dto.test.ts)
- **Note:** Read-only view; marks are entered through the results module, not here.

### Grading scales (grade bands / GPA)

- **App URL:** /grading
- **API:** `/api/v1/grading`
- **Backend:** [backend/src/modules/grading/](../backend/src/modules/grading): [grading.routes.ts](../backend/src/modules/grading/grading.routes.ts), [grading.service.ts](../backend/src/modules/grading/grading.service.ts), [grading.core.ts](../backend/src/modules/grading/grading.core.ts), [grading.resolver.ts](../backend/src/modules/grading/grading.resolver.ts)
- **Frontend:** [pages/grading/GradingScales.tsx](../frontend/src/pages/grading/GradingScales.tsx), [pages/grading/GradingScalesPanel.tsx](../frontend/src/pages/grading/GradingScalesPanel.tsx), [pages/grading/GradingScaleFormModal.tsx](../frontend/src/pages/grading/GradingScaleFormModal.tsx)
- **DB models:** `GradingScale`
- **Tests:** [grading-promotion-exams-logic.test.ts](../backend/tests/grading-promotion-exams-logic.test.ts)
- **Note:** grading.resolver/core compute grades used by results, report cards and promotion; frontend/src/pages/results/gradePoints.ts holds a client-side copy.

### Marks entry, result sheet and student marksheet

- **App URL:** /results
- **API:** `/api/v1/results`
- **Backend:** [backend/src/modules/results/](../backend/src/modules/results): [results.routes.ts](../backend/src/modules/results/results.routes.ts), [results.service.ts](../backend/src/modules/results/results.service.ts), [results.controller.ts](../backend/src/modules/results/results.controller.ts), [results.repository.ts](../backend/src/modules/results/results.repository.ts)
- **Frontend:** [pages/results/MarksEntry.tsx](../frontend/src/pages/results/MarksEntry.tsx), [pages/results/marks](../frontend/src/pages/results/marks)
- **DB models:** `ExamResult`, `Exam`, `SubjectOffering`, `Student`, `Class`, `Section`, `AuditLog`
- **Permission key:** `exams`
- **Tests:** [results-marksheet.test.ts](../backend/tests/results-marksheet.test.ts)
- **Note:** /results route switches by role in App.tsx (ResultsRoute): staff get MarksEntry, students/guardians get MyExamResults.

### Report card PDF

- **App URL:** /results
- **API:** `/api/v1/results`
- **Backend:** [backend/src/modules/results/](../backend/src/modules/results): [reportCard.pdf.ts](../backend/src/modules/results/reportCard.pdf.ts), [results.service.ts](../backend/src/modules/results/results.service.ts)
- **Frontend:** [pages/results/marks/ReportCardDrawer.tsx](../frontend/src/pages/results/marks/ReportCardDrawer.tsx)
- **DB models:** `ExamResult`, `Institution`, `Attendance`
- **Permission key:** `exams`
- **Tests:** [report-card-pdf.test.ts](../backend/tests/report-card-pdf.test.ts)
- **Note:** PDF layout lives server-side in reportCard.pdf.ts; pulls attendance and institution branding.

### My exam results (student/guardian view)

- **App URL:** /results
- **API:** `/api/v1/results/me`
- **Backend:** [backend/src/modules/results/](../backend/src/modules/results): [results.routes.ts](../backend/src/modules/results/results.routes.ts), [results.service.ts](../backend/src/modules/results/results.service.ts)
- **Frontend:** [pages/results/MyExamResults.tsx](../frontend/src/pages/results/MyExamResults.tsx)
- **DB models:** `ExamResult`, `Exam`, `Student`
- **Permission key:** `exams`
- **Tests:** [results-marksheet.test.ts](../backend/tests/results-marksheet.test.ts)
- **Note:** Only published exams should show; same URL as marks entry, role decides the page.

### Merit list, class performance and result insights

- **App URL:** /results/merit-list, /results/class-performance
- **API:** `/api/v1/results`
- **Backend:** [backend/src/modules/results/](../backend/src/modules/results): [results.routes.ts](../backend/src/modules/results/results.routes.ts), [results.insights.service.ts](../backend/src/modules/results/results.insights.service.ts), [results.insights.logic.ts](../backend/src/modules/results/results.insights.logic.ts)
- **Frontend:** [pages/results/MeritList.tsx](../frontend/src/pages/results/MeritList.tsx), [pages/results/ClassPerformance.tsx](../frontend/src/pages/results/ClassPerformance.tsx), [pages/results/insights.queries.ts](../frontend/src/pages/results/insights.queries.ts), [pages/results/ClassExamFilters.tsx](../frontend/src/pages/results/ClassExamFilters.tsx)
- **DB models:** `ExamResult`, `Exam`, `Class`, `Section`, `Student`
- **Permission key:** `exams`
- **Tests:** [grading-promotion-exams-logic.test.ts](../backend/tests/grading-promotion-exams-logic.test.ts)
- **Note:** Endpoints /merit-list and /class-analytics; ranking math is in results.insights.logic.ts.

### Transcript and progress report

- **App URL:** /results/transcript
- **API:** `/api/v1/results`
- **Backend:** [backend/src/modules/results/](../backend/src/modules/results): [results.routes.ts](../backend/src/modules/results/results.routes.ts), [results.insights.service.ts](../backend/src/modules/results/results.insights.service.ts)
- **Frontend:** [pages/results/TranscriptPage.tsx](../frontend/src/pages/results/TranscriptPage.tsx), [pages/results/TranscriptDocument.tsx](../frontend/src/pages/results/TranscriptDocument.tsx), [pages/results/ProgressReport.tsx](../frontend/src/pages/results/ProgressReport.tsx)
- **DB models:** `ExamResult`, `AcademicYear`, `Student`
- **Permission key:** `exams`
- **Note:** Endpoints /transcript/:studentId and /progress/:studentId; ProgressReport is also embedded in the student profile page.

### Lecture materials (class notes/files)

- **App URL:** /lectures
- **API:** `/api/v1/lectures`
- **Backend:** [backend/src/modules/lectures/](../backend/src/modules/lectures): [lecture.routes.ts](../backend/src/modules/lectures/lecture.routes.ts), [lecture.service.ts](../backend/src/modules/lectures/lecture.service.ts), [lecture.controller.ts](../backend/src/modules/lectures/lecture.controller.ts)
- **Frontend:** [pages/lacture/Lacture.tsx](../frontend/src/pages/lacture/Lacture.tsx), [pages/lacture/MyLectureMaterials.tsx](../frontend/src/pages/lacture/MyLectureMaterials.tsx), [pages/lacture/LectureMaterialFormModal.tsx](../frontend/src/pages/lacture/LectureMaterialFormModal.tsx), [pages/lacture/MaterialDetailModal.tsx](../frontend/src/pages/lacture/MaterialDetailModal.tsx)
- **DB models:** `LectureMaterial`, `LectureMaterialComment`, `Branch`, `Student`
- **Note:** Frontend folder is misspelled 'lacture'; /lectures switches by role (LectureRoute in App.tsx).

### Assignments and student submissions

- **App URL:** /lectures
- **API:** `/api/v1/assignments`
- **Backend:** [backend/src/modules/assignments/](../backend/src/modules/assignments): [assignment.routes.ts](../backend/src/modules/assignments/assignment.routes.ts), [assignment.service.ts](../backend/src/modules/assignments/assignment.service.ts), [assignment.controller.ts](../backend/src/modules/assignments/assignment.controller.ts)
- **Frontend:** [pages/lacture/AssignmentFormModal.tsx](../frontend/src/pages/lacture/AssignmentFormModal.tsx), [pages/lacture/AssignmentSubmissionsModal.tsx](../frontend/src/pages/lacture/AssignmentSubmissionsModal.tsx), [pages/lacture/SubmissionFormModal.tsx](../frontend/src/pages/lacture/SubmissionFormModal.tsx)
- **DB models:** `Assignment`, `Branch`, `Student`
- **Note:** No standalone page; assignments live as modals inside the lectures page. No tests yet.

### Class timetable (period grid, class/teacher views, PDF)

- **App URL:** /timetables, /timetable/create, /timetable/class, /timetable/teacher
- **API:** `/api/v1/timetables`
- **Backend:** [backend/src/modules/timetables/](../backend/src/modules/timetables): [timetables.routes.ts](../backend/src/modules/timetables/timetables.routes.ts), [timetables.service.ts](../backend/src/modules/timetables/timetables.service.ts), [timetable.pdf.ts](../backend/src/modules/timetables/timetable.pdf.ts)
- **Frontend:** [pages/timetables/TimetableGrid.tsx](../frontend/src/pages/timetables/TimetableGrid.tsx), [pages/timetables](../frontend/src/pages/timetables), [pages/timetable/CreateTimetable.tsx](../frontend/src/pages/timetable/CreateTimetable.tsx), [pages/timetable/ClassTimetable.tsx](../frontend/src/pages/timetable/ClassTimetable.tsx), [pages/timetable/TeacherTimetable.tsx](../frontend/src/pages/timetable/TeacherTimetable.tsx)
- **DB models:** `TimetableSlot`, `Teacher`, `Branch`, `Institution`, `Student`
- **Tests:** [timetable-branch-resolution.test.ts](../backend/tests/timetable-branch-resolution.test.ts), [timetable-pdf-and-fixes.test.ts](../backend/tests/timetable-pdf-and-fixes.test.ts)
- **Note:** Two frontend folders (timetable = older pages, timetables = new grid); TimetableSlot also drives attendance, subject attendance and AI workload.

### Student promotion to next class/year

- **App URL:** /promotion
- **API:** `/api/v1/promotion`
- **Backend:** [backend/src/modules/promotion/](../backend/src/modules/promotion): [promotion.routes.ts](../backend/src/modules/promotion/promotion.routes.ts), [promotion.service.ts](../backend/src/modules/promotion/promotion.service.ts), [promotion.logic.ts](../backend/src/modules/promotion/promotion.logic.ts)
- **Frontend:** [pages/promotion/Promotion.tsx](../frontend/src/pages/promotion/Promotion.tsx), [pages/promotion/PromotionRunTab.tsx](../frontend/src/pages/promotion/PromotionRunTab.tsx), [pages/promotion/PromotionHistoryTab.tsx](../frontend/src/pages/promotion/PromotionHistoryTab.tsx), [pages/promotion/PromotionPreviewModal.tsx](../frontend/src/pages/promotion/PromotionPreviewModal.tsx)
- **DB models:** `PromotionRecord`, `Student`, `Class`, `Section`, `AcademicYear`, `Exam`, `ExamResult`
- **Tests:** [grading-promotion-exams-logic.test.ts](../backend/tests/grading-promotion-exams-logic.test.ts)
- **Note:** Bulk-moves students using exam results + grading; preview before run; risky for data, test carefully.

### Daily student attendance (entry, monthly, report, my view)

- **App URL:** /attendance, /attendance/monthly, /attendance/report
- **API:** `/api/v1/attendance`
- **Backend:** [backend/src/modules/attendance/](../backend/src/modules/attendance): [attendance.routes.ts](../backend/src/modules/attendance/attendance.routes.ts), [attendance.service.ts](../backend/src/modules/attendance/attendance.service.ts), [attendance.logic.ts](../backend/src/modules/attendance/attendance.logic.ts), [attendance.scope.ts](../backend/src/modules/attendance/attendance.scope.ts), [attendance.alerts.ts](../backend/src/modules/attendance/attendance.alerts.ts)
- **Frontend:** [pages/attendance/AttendanceEntry.tsx](../frontend/src/pages/attendance/AttendanceEntry.tsx), [pages/attendance/AttendanceMonthly.tsx](../frontend/src/pages/attendance/AttendanceMonthly.tsx), [pages/attendance/AttendanceReport.tsx](../frontend/src/pages/attendance/AttendanceReport.tsx), [pages/attendance/AttendanceMyView.tsx](../frontend/src/pages/attendance/AttendanceMyView.tsx), [pages/attendance/AttendanceRegisterSheet.tsx](../frontend/src/pages/attendance/AttendanceRegisterSheet.tsx)
- **DB models:** `Attendance`, `Student`, `Section`, `Teacher`, `TimetableSlot`
- **Permission key:** `attendance`
- **Tests:** [attendance-sheet.test.ts](../backend/tests/attendance-sheet.test.ts), [attendance-qr-payroll-logic.test.ts](../backend/tests/attendance-qr-payroll-logic.test.ts), [reports-attendance-rate.test.ts](../backend/tests/reports-attendance-rate.test.ts)
- **Note:** attendance.alerts sends absence notifications to guardians; POST /assign-teacher needs attendance 'edit'. Staff attendance is a separate module. Parent loop: the register saves with `absenceSms:false` (in-app only), then GET/POST /absence-alerts preview and send the absence SMS on confirm ([components/parentLoop/](../frontend/src/components/parentLoop)); tests [mobilenav-parent-loop.test.ts](../backend/tests/mobilenav-parent-loop.test.ts); doc [mobile-nav-parent-loop.md](features/mobile-nav-parent-loop.md).

### Subject-wise (period) attendance

- **App URL:** /subject-attendance
- **API:** `/api/v1/subject-attendance`
- **Backend:** [backend/src/modules/subject-attendance/](../backend/src/modules/subject-attendance): [subject-attendance.routes.ts](../backend/src/modules/subject-attendance/subject-attendance.routes.ts), [subject-attendance.service.ts](../backend/src/modules/subject-attendance/subject-attendance.service.ts), [subject-attendance.logic.ts](../backend/src/modules/subject-attendance/subject-attendance.logic.ts)
- **Frontend:** [pages/subject-attendance/SubjectAttendancePage.tsx](../frontend/src/pages/subject-attendance/SubjectAttendancePage.tsx), [pages/subject-attendance/SubjectMarkPanel.tsx](../frontend/src/pages/subject-attendance/SubjectMarkPanel.tsx), [pages/subject-attendance/SubjectReportPanel.tsx](../frontend/src/pages/subject-attendance/SubjectReportPanel.tsx), [pages/subject-attendance/SubjectAttendanceMyView.tsx](../frontend/src/pages/subject-attendance/SubjectAttendanceMyView.tsx)
- **DB models:** `SubjectAttendance`, `SubjectOffering`, `Subject`, `Section`, `Student`, `Teacher`, `TimetableSlot`
- **Permission key:** `attendance`
- **Note:** Shares the 'attendance' permission with daily attendance; depends on curriculum offerings and timetable slots. No tests yet.

### Coaching mode (batches, course fees, tutor pay)

- **App URL:** /coaching, /coaching/batches/:id, /coaching/tutor-pay; "Enrol into batch" in the admission enquiry drawer
- **API:** `/api/v1/coaching`
- **Backend:** [backend/src/modules/coaching/](../backend/src/modules/coaching): [coaching.routes.ts](../backend/src/modules/coaching/coaching.routes.ts), [coaching.service.ts](../backend/src/modules/coaching/coaching.service.ts), [coaching.logic.ts](../backend/src/modules/coaching/coaching.logic.ts), [coaching.dto.ts](../backend/src/modules/coaching/coaching.dto.ts), [coaching.reminders.ts](../backend/src/modules/coaching/coaching.reminders.ts) (instalment SMS follow-up), [coaching.scheduler.ts](../backend/src/modules/coaching/coaching.scheduler.ts) (daily ~10:00 Dhaka, started in server.ts)
- **Frontend:** [pages/coaching/BatchesPage.tsx](../frontend/src/pages/coaching/BatchesPage.tsx), [pages/coaching/BatchDetailPage.tsx](../frontend/src/pages/coaching/BatchDetailPage.tsx), [pages/coaching/BatchFormModal.tsx](../frontend/src/pages/coaching/BatchFormModal.tsx), [pages/coaching/EnrolDialog.tsx](../frontend/src/pages/coaching/EnrolDialog.tsx), [pages/coaching/TutorPayPage.tsx](../frontend/src/pages/coaching/TutorPayPage.tsx), [pages/coaching/EnquiryEnrolSection.tsx](../frontend/src/pages/coaching/EnquiryEnrolSection.tsx), [pages/coaching/ReminderDialog.tsx](../frontend/src/pages/coaching/ReminderDialog.tsx), Bangla in [i18n/bn.coaching.ts](../frontend/src/i18n/bn.coaching.ts)
- **DB models:** `CoachingBatch`, `CoachingEnrolment`, `CoachingEnrolmentInvoice` (+ existing `Invoice`, `FeeCategory`, `Student`, `AdmissionEnquiry`)
- **Module switch:** `coaching` (default off)
- **Permission key:** `coaching`
- **Tests:** [coaching.test.ts](../backend/tests/coaching.test.ts) (incl. last-seat race), [coaching-logic.test.ts](../backend/tests/coaching-logic.test.ts), [coaching-reminders.test.ts](../backend/tests/coaching-reminders.test.ts), [coaching-reminders-logic.test.ts](../backend/tests/coaching-reminders-logic.test.ts); quick-start switch in [dayone-quickstart-api.test.ts](../backend/tests/dayone-quickstart-api.test.ts)
- **Feature doc:** [docs/features/coaching-mode.md](features/coaching-mode.md)

### Tutor sessions and payouts (coaching)

- **API:** `/api/v1/coaching/tutor-payouts` (sessions, payouts build/adjust/approve/unapprove/pay, my payouts, options)
- **Backend:** [tutorPayouts.logic.ts](../backend/src/modules/coaching/tutorPayouts.logic.ts), [tutorPayouts.service.ts](../backend/src/modules/coaching/tutorPayouts.service.ts), [tutorPayouts.dto.ts](../backend/src/modules/coaching/tutorPayouts.dto.ts), [tutorPayouts.routes.ts](../backend/src/modules/coaching/tutorPayouts.routes.ts) (handlers inline; mounted in app.ts before the coaching router)
- **Frontend:** [TutorSessionsPage.tsx](../frontend/src/pages/coaching/TutorSessionsPage.tsx), [PayoutsPage.tsx](../frontend/src/pages/coaching/PayoutsPage.tsx), [MyPayoutsPage.tsx](../frontend/src/pages/coaching/MyPayoutsPage.tsx), [PayoutStatement.tsx](../frontend/src/pages/coaching/PayoutStatement.tsx), [tutorPayouts.api.ts](../frontend/src/pages/coaching/tutorPayouts.api.ts); Bangla in [bn.tutorPayouts.ts](../frontend/src/i18n/bn.tutorPayouts.ts)
- **DB models:** `TutorSession`, `TutorPayout` (one per school, tutor, month; `ledgerEntryId` → one `LedgerEntry` on paid); batch pay types `PER_SESSION`, `PER_HOUR`
- **Module switch:** `tutor_payouts` (default off) plus `coaching`
- **Permission key:** `tutorPayouts`
- **Tests:** [tutor-payouts-logic.test.ts](../backend/tests/tutor-payouts-logic.test.ts), [tutor-payouts.test.ts](../backend/tests/tutor-payouts.test.ts)
- **Feature doc:** [features/tutor-payouts.md](features/tutor-payouts.md)
- **Note:** Course fees go through `FeeService.createInvoice` (no second billing path); `CoachingEnrolmentInvoice` only maps (enrolment, instalment) → invoice so billing is idempotent. Tutor pay is report-only. Instalment SMS go through `sendSms()` with the school's institutionId (SMS credits). The coaching quick-start template ([saas/quickStart.service.ts](../backend/src/modules/saas/quickStart.service.ts)) switches the module on.

### Character, behaviour points and badges (Islamic)

- **App URL:** /character, /character/mine
- **API:** `/api/v1/character`
- **Backend:** [backend/src/modules/character/](../backend/src/modules/character): [character.routes.ts](../backend/src/modules/character/character.routes.ts), [character.service.ts](../backend/src/modules/character/character.service.ts), [character.logic.ts](../backend/src/modules/character/character.logic.ts)
- **Frontend:** [pages/character/CharacterPage.tsx](../frontend/src/pages/character/CharacterPage.tsx), [pages/character/MyCharacter.tsx](../frontend/src/pages/character/MyCharacter.tsx), [pages/character/StudentCharacterTab.tsx](../frontend/src/pages/character/StudentCharacterTab.tsx), [pages/character/tabs](../frontend/src/pages/character/tabs)
- **DB models:** `CharacterTrait`, `CharacterScore`, `CharacterPointEntry`, `CharacterBadge`, `CharacterAward`, `CharacterComment`, `CharacterPeriod`, `CharacterSettings`, `AcademicYear`, `Attendance`
- **Module switch:** `islamic.character`
- **Tests:** [character.test.ts](../backend/tests/character.test.ts), [character-logic.test.ts](../backend/tests/character-logic.test.ts), [character-logic.test.ts](../frontend/src/pages/character/__tests__/character-logic.test.ts)
- **Feature doc:** [docs/features/T2-character-badges.md](features/T2-character-badges.md)
- **Note:** Hidden unless Settings > Modules turns on islamic.character (both backend requireModule and frontend route module prop).

### Holidays and holiday calendar

- **App URL:** /holidays
- **API:** `/api/v1/holidays`
- **Backend:** [backend/src/modules/holidays/](../backend/src/modules/holidays): [holiday.routes.ts](../backend/src/modules/holidays/holiday.routes.ts), [holiday.service.ts](../backend/src/modules/holidays/holiday.service.ts), [holiday.defaults.ts](../backend/src/modules/holidays/holiday.defaults.ts), [holiday.feed.ts](../backend/src/modules/holidays/holiday.feed.ts), [holiday.scheduler.ts](../backend/src/modules/holidays/holiday.scheduler.ts)
- **Frontend:** [pages/holidays/ManageHoliday.tsx](../frontend/src/pages/holidays/ManageHoliday.tsx), [pages/holidays/HolidayMonthCalendar.tsx](../frontend/src/pages/holidays/HolidayMonthCalendar.tsx)
- **DB models:** `Holiday`, `HolidayCalendar`
- **Tests:** [holiday-defaults.test.ts](../backend/tests/holiday-defaults.test.ts)
- **Note:** holiday.defaults seeds national holidays; scheduler/feed run in background; holidays also read by AI module.

### AI hub (insights, ask, compose, risk, forecast, workload tabs)

- **App URL:** /ai, /ai-insights
- **API:** `/api/v1/ai`
- **Backend:** [backend/src/modules/ai/](../backend/src/modules/ai): [ai.routes.ts](../backend/src/modules/ai/ai.routes.ts), [ai.service.ts](../backend/src/modules/ai/ai.service.ts), [ai.analytics.service.ts](../backend/src/modules/ai/ai.analytics.service.ts), [ai.client.ts](../backend/src/modules/ai/ai.client.ts), [ai.logic.ts](../backend/src/modules/ai/ai.logic.ts), [ai.templates.ts](../backend/src/modules/ai/ai.templates.ts)
- **Frontend:** [pages/ai/AiHub.tsx](../frontend/src/pages/ai/AiHub.tsx), [pages/ai/AiInsights.tsx](../frontend/src/pages/ai/AiInsights.tsx), [pages/ai/tabs](../frontend/src/pages/ai/tabs)
- **DB models:** `AiInteraction`, `UsageRecord`, `Student`, `Attendance`, `ExamResult`, `Invoice`, `Payment`, `TimetableSlot`, `StaffProfile`
- **Tests:** [ai-logic.test.ts](../backend/tests/ai-logic.test.ts)
- **Note:** Reads across fees, attendance, exams and HR; rate-limited; AI/attendance WIP is parked on branch wip/ai-attendance per memory.

### AI settings per task, usage and cost, Bangla check (Track H)

- **App URL:** /ai/settings, /ai/usage
- **API:** `/api/v1/ai/settings`, `/api/v1/ai/settings/platform` (SUPER_ADMIN), `/api/v1/ai/usage`
- **Backend:** [ai.settings.service.ts](../backend/src/modules/ai/ai.settings.service.ts), [ai.settings.logic.ts](../backend/src/modules/ai/ai.settings.logic.ts), [ai.quality.ts](../backend/src/modules/ai/ai.quality.ts), [ai.client.ts](../backend/src/modules/ai/ai.client.ts) (`runAi`, `completeRouted`, `aiProviders`)
- **Frontend:** [pages/ai/AiSettingsPage.tsx](../frontend/src/pages/ai/AiSettingsPage.tsx), [pages/ai/AiUsagePage.tsx](../frontend/src/pages/ai/AiUsagePage.tsx), [pages/ai/aiConfig.api.ts](../frontend/src/pages/ai/aiConfig.api.ts), [i18n/bn.aiConfig.ts](../frontend/src/i18n/bn.aiConfig.ts)
- **DB models:** `AiSettings` (one per school + `scopeKey='PLATFORM'`), `AiUsageLog`
- **Tests:** [ai-config-logic.test.ts](../backend/tests/ai-config-logic.test.ts), [ai-config-api.test.ts](../backend/tests/ai-config-api.test.ts)
- **Feature doc:** [docs/features/H-ai-config.md](features/H-ai-config.md)
- **Note:** ADMIN/SUPER_ADMIN only (requireRole, like the knowledge base); no API keys in the DB. Every `runAi` call reads these settings and writes `AiUsageLog`; tests mock providers with `jest.spyOn(aiProviders, ...)`.

### AI drafts review (report-card comments, generated text)

- **App URL:** /ai/review
- **API:** `/api/v1/ai`
- **Backend:** [backend/src/modules/ai/](../backend/src/modules/ai): [ai.routes.ts](../backend/src/modules/ai/ai.routes.ts), [ai.service.ts](../backend/src/modules/ai/ai.service.ts), [ai.repository.ts](../backend/src/modules/ai/ai.repository.ts)
- **Frontend:** [pages/ai/AiDrafts.tsx](../frontend/src/pages/ai/AiDrafts.tsx)
- **DB models:** `AiDraft`, `AiInteraction`
- **Tests:** [ai-logic.test.ts](../backend/tests/ai-logic.test.ts)
- **Note:** Generated comments are drafts until a human approves them.

### AI fee recovery (one SMS draft per overdue family, staff approve and send)

- **App URL:** /ai/fee-recovery; Today card "Chase overdue fees"
- **API:** `/api/v1/ai/fee-recovery` (GET, /card, /prepare, /approve, /:id/reject, /settings)
- **Backend:** [feeRecovery.logic.ts](../backend/src/modules/ai/feeRecovery.logic.ts), [feeRecovery.service.ts](../backend/src/modules/ai/feeRecovery.service.ts), [feeRecovery.scheduler.ts](../backend/src/modules/ai/feeRecovery.scheduler.ts); sender `sendOneReminder` / shared gap in [fee-dues/reminders.service.ts](../backend/src/modules/fee-dues/reminders.service.ts); coaching uses the same gap in [coaching.reminders.ts](../backend/src/modules/coaching/coaching.reminders.ts)
- **Frontend:** [pages/ai/FeeRecoveryPage.tsx](../frontend/src/pages/ai/FeeRecoveryPage.tsx), [feeRecovery.api.ts](../frontend/src/pages/ai/feeRecovery.api.ts), [pages/today/FeeRecoveryTodayCard.tsx](../frontend/src/pages/today/FeeRecoveryTodayCard.tsx); Bangla in [bn.feeRecovery.ts](../frontend/src/i18n/bn.feeRecovery.ts)
- **DB models:** `AiDraft` (feature `fee_recovery`, `sendError`, `meta`), `AiSettings.feeRecovery`, `StudentFeeStatus.lastRemindedAt`
- **Permission key:** `aiFeeRecovery`; plan feature `ai`
- **Tests:** [ai-fee-recovery-logic.test.ts](../backend/tests/ai-fee-recovery-logic.test.ts), [ai-fee-recovery.test.ts](../backend/tests/ai-fee-recovery.test.ts), [coaching-reminders.test.ts](../backend/tests/coaching-reminders.test.ts)
- **Feature doc:** [features/ai-fee-recovery.md](features/ai-fee-recovery.md)

### AI knowledge base, guardian chat and public admission assistant

- **App URL:** /ai/knowledge, /ai/assistant, /admission-assistant/:slug
- **API:** `/api/v1/ai`
- **Backend:** [backend/src/modules/ai/](../backend/src/modules/ai): [ai.knowledge.service.ts](../backend/src/modules/ai/ai.knowledge.service.ts), [ai.embeddings.ts](../backend/src/modules/ai/ai.embeddings.ts), [ai.retrieval.ts](../backend/src/modules/ai/ai.retrieval.ts), [ai.routes.ts](../backend/src/modules/ai/ai.routes.ts)
- **Frontend:** [pages/ai/KnowledgeBase.tsx](../frontend/src/pages/ai/KnowledgeBase.tsx), [pages/ai/GuardianChat.tsx](../frontend/src/pages/ai/GuardianChat.tsx), [pages/ai/AdmissionAssistant.tsx](../frontend/src/pages/ai/AdmissionAssistant.tsx)
- **DB models:** `KnowledgeDocument`, `AdmissionEnquiry`, `Guardian`, `Notice`, `Holiday`
- **Tests:** [ai-logic.test.ts](../backend/tests/ai-logic.test.ts)
- **Note:** Admission assistant endpoint is registered before authenticate (public, no login) — treat changes as security-sensitive.

## People & access

### Log in, sign up, verify email, reset password

- **App URL:** /login, /register, /verify-email, /reset-password
- **API:** `/api/v1/auth`
- **Backend:** [backend/src/modules/auth/](../backend/src/modules/auth): [auth.routes.ts](../backend/src/modules/auth/auth.routes.ts), [auth.service.ts](../backend/src/modules/auth/auth.service.ts), [auth.registration.service.ts](../backend/src/modules/auth/auth.registration.service.ts), [auth.mail.ts](../backend/src/modules/auth/auth.mail.ts), [app.ts](../backend/src/app.ts)
- **Frontend:** [pages/Login.tsx](../frontend/src/pages/Login.tsx), [pages/Register.tsx](../frontend/src/pages/Register.tsx), [pages/VerifyEmail.tsx](../frontend/src/pages/VerifyEmail.tsx), [pages/ResetPassword.tsx](../frontend/src/pages/ResetPassword.tsx)
- **DB models:** `User`, `VerificationToken`, `RefreshToken`
- **Tests:** [auth-foundation.test.ts](../backend/tests/auth-foundation.test.ts)
- **Note:** Rate limiters for login/refresh/register/forgot-password live in backend/src/app.ts, not the module; pages/ResetPassword.tsx is the public flow, pages/students/ResetPassword.tsx is the admin tool.

### Two-factor login and active sessions (log out everywhere)

- **App URL:** /settings?tab=security
- **API:** `/api/v1/auth (/2fa, /sessions, /logout-all)`
- **Backend:** [backend/src/modules/auth/](../backend/src/modules/auth): [auth.twofactor.service.ts](../backend/src/modules/auth/auth.twofactor.service.ts), [sessions.controller.ts](../backend/src/modules/auth/sessions.controller.ts), [sessions.service.ts](../backend/src/modules/auth/sessions.service.ts), [auth.routes.ts](../backend/src/modules/auth/auth.routes.ts)
- **Frontend:** [pages/settings/SecuritySettings.tsx](../frontend/src/pages/settings/SecuritySettings.tsx), [pages/settings/SessionsCard.tsx](../frontend/src/pages/settings/SessionsCard.tsx), [pages/settings/ChangePasswordCard.tsx](../frontend/src/pages/settings/ChangePasswordCard.tsx)
- **DB models:** `OtpCode`, `BackupCode`, `RefreshToken`, `User`
- **Tests:** [auth-foundation.test.ts](../backend/tests/auth-foundation.test.ts)
- **Note:** 2FA verify limiter is in app.ts (/api/v1/auth/login/verify-2fa); change-password itself goes through /api/v1/users/change-password.

### Student list, add/edit/delete students, student profile

- **App URL:** /students, /students/:id
- **API:** `/api/v1/students`
- **Backend:** [backend/src/modules/students/](../backend/src/modules/students): [student.routes.ts](../backend/src/modules/students/student.routes.ts), [student.service.ts](../backend/src/modules/students/student.service.ts), [student.repository.ts](../backend/src/modules/students/student.repository.ts), [student.dto.ts](../backend/src/modules/students/student.dto.ts)
- **Frontend:** [pages/students/StudentList.tsx](../frontend/src/pages/students/StudentList.tsx), [pages/students/StudentListStaff.tsx](../frontend/src/pages/students/StudentListStaff.tsx), [pages/students/StudentEditDrawer.tsx](../frontend/src/pages/students/StudentEditDrawer.tsx), [pages/students/profile](../frontend/src/pages/students/profile), [pages/students/StudentPortalView.tsx](../frontend/src/pages/students/StudentPortalView.tsx)
- **DB models:** `Student`, `StudentDocument`, `Class`, `Section`
- **Permission key:** `students`
- **Tests:** [students-phase2.test.ts](../backend/tests/students-phase2.test.ts), [ownership.test.ts](../backend/tests/ownership.test.ts), [branches-scope.test.ts](../backend/tests/branches-scope.test.ts)
- **Note:** Branch scoping (T6) filters lists; deletes go to Trash (T5) so restore logic is in modules/trash.

### Admit a new student (admission wizard)

- **App URL:** /students/admission
- **API:** `/api/v1/students`
- **Backend:** [backend/src/modules/students/](../backend/src/modules/students): [student.routes.ts](../backend/src/modules/students/student.routes.ts), [student.service.ts](../backend/src/modules/students/student.service.ts)
- **Frontend:** [pages/students/StudentsAdmission.tsx](../frontend/src/pages/students/StudentsAdmission.tsx), [pages/students/admission](../frontend/src/pages/students/admission), [pages/students/studentFormUtils.ts](../frontend/src/pages/students/studentFormUtils.ts)
- **DB models:** `Student`, `Guardian`, `GuardianStudent`, `CustomFieldDefinition`
- **Permission key:** `students`
- **Tests:** [students-phase2.test.ts](../backend/tests/students-phase2.test.ts)
- **Note:** Wizard steps in pages/students/admission/ also render custom fields (Step2/Step5, useAdmissionForm.ts).

### Online admission applications (public form + approve)

- **App URL:** /apply-admission (public), /students/online-registrations
- **API:** `/api/v1/student-applications (public), /api/v1/students/:id/approve`
- **Backend:** [backend/src/modules/students/](../backend/src/modules/students): [student.public.routes.ts](../backend/src/modules/students/student.public.routes.ts), [student.routes.ts](../backend/src/modules/students/student.routes.ts), [student.service.ts](../backend/src/modules/students/student.service.ts)
- **Frontend:** [pages/public/StudentRegistration.tsx](../frontend/src/pages/public/StudentRegistration.tsx), [pages/students/OnlineRegistrations.tsx](../frontend/src/pages/students/OnlineRegistrations.tsx)
- **DB models:** `Student`
- **Permission key:** `students (approve)`
- **Tests:** [student-applications.test.ts](../backend/tests/student-applications.test.ts)
- **Note:** Public apply limiter is in app.ts; not the same as the CRM enquiry flow in modules/enquiries (/admissions/enquiries).

### Bulk import students, assign roll numbers, reset student password

- **App URL:** /students/bulk-data, /students/assign-roll-no, /students/reset-password
- **API:** `/api/v1/students (/bulk-import, /roll-numbers, /:id/reset-password)`
- **Backend:** [backend/src/modules/students/](../backend/src/modules/students): [student.routes.ts](../backend/src/modules/students/student.routes.ts), [student.service.ts](../backend/src/modules/students/student.service.ts)
- **Frontend:** [pages/students/AddBulkData.tsx](../frontend/src/pages/students/AddBulkData.tsx), [pages/students/bulkImportPreview.ts](../frontend/src/pages/students/bulkImportPreview.ts), [pages/students/AssignRollNo.tsx](../frontend/src/pages/students/AssignRollNo.tsx), [pages/students/ResetPassword.tsx](../frontend/src/pages/students/ResetPassword.tsx)
- **DB models:** `Student`, `User`
- **Permission key:** `students`
- **Tests:** [students-phase2.test.ts](../backend/tests/students-phase2.test.ts)
- **Note:** Student categories page (/students/categories) is backed by modules/academics, not students.

### Guardians / parents list and guardian-child links

- **App URL:** /parents
- **API:** `/api/v1/guardians`
- **Backend:** [backend/src/modules/guardians/](../backend/src/modules/guardians): [guardian.routes.ts](../backend/src/modules/guardians/guardian.routes.ts), [guardian.service.ts](../backend/src/modules/guardians/guardian.service.ts), [guardian.repository.ts](../backend/src/modules/guardians/guardian.repository.ts)
- **Frontend:** [pages/parents/ParentsList.tsx](../frontend/src/pages/parents/ParentsList.tsx), [pages/users/GuardianChildrenLinker.tsx](../frontend/src/pages/users/GuardianChildrenLinker.tsx)
- **DB models:** `Guardian`, `GuardianStudent`, `User`
- **Permission key:** `guardians`
- **Tests:** [family.test.ts](../backend/tests/family.test.ts), [permissions.test.ts](../backend/tests/permissions.test.ts), [trash.test.ts](../backend/tests/trash.test.ts)
- **Note:** Guardian links also feed Families (T3) via families.sync.ts — change one, check the other.

### Family profile (siblings, shared guardians, family payments)

- **App URL:** /families, /families/:id, /family/mine
- **API:** `/api/v1/families (+ /api/v1/fees/gateway/family)`
- **Backend:** [backend/src/modules/families/](../backend/src/modules/families): [families.routes.ts](../backend/src/modules/families/families.routes.ts), [families.service.ts](../backend/src/modules/families/families.service.ts), [families.logic.ts](../backend/src/modules/families/families.logic.ts), [families.payments.ts](../backend/src/modules/families/families.payments.ts), [families.sync.ts](../backend/src/modules/families/families.sync.ts)
- **Frontend:** [pages/families/FamilyPages.tsx](../frontend/src/pages/families/FamilyPages.tsx), [pages/families/FamilyProfileView.tsx](../frontend/src/pages/families/FamilyProfileView.tsx), [pages/families/families.api.ts](../frontend/src/pages/families/families.api.ts), [pages/families/family.logic.ts](../frontend/src/pages/families/family.logic.ts)
- **DB models:** `Family`, `FamilyGuardian`, `FamilyStudent`, `FamilyNote`, `FamilyPayment`, `FamilyPaymentAllocation`
- **Permission key:** `families`
- **Tests:** [family.test.ts](../backend/tests/family.test.ts), [family-logic.test.ts](../backend/tests/family-logic.test.ts)
- **Feature doc:** [docs/features/T3-family-profile.md](features/T3-family-profile.md)
- **Note:** Coupled to fees: family payments allocate across sibling invoices; online pay uses the fee gateway router.

### Staff list and staff roles (designations)

- **App URL:** /staff, /staff/roles
- **API:** `/api/v1/staff-management`
- **Backend:** [backend/src/modules/staff/](../backend/src/modules/staff): [staff.routes.ts](../backend/src/modules/staff/staff.routes.ts), [staff.service.ts](../backend/src/modules/staff/staff.service.ts), [staff.controller.ts](../backend/src/modules/staff/staff.controller.ts), [staff.loginRole.ts](../backend/src/modules/staff/staff.loginRole.ts) (job title to login role, also used by HR)
- **Frontend:** [pages/staff/StaffList.tsx](../frontend/src/pages/staff/StaffList.tsx), [pages/staff/StaffRoles.tsx](../frontend/src/pages/staff/StaffRoles.tsx)
- **DB models:** `StaffRole`, `StaffProfile`, `User`
- **Permission key:** `staff`
- **Note:** Folder is modules/staff but mounted as /staff-management; StaffRole (job title) is not the same as permission roles (modules/permissions).

### Teacher/staff Bangladesh details (Track D)

- **App URL:** Edit a staff member on /staff, or a teacher on /teacher/details (panel "Bangladesh details")
- **API:** `/api/v1/employee-details` (`GET /me`, `GET /:userId`, `PUT /:userId`)
- **Backend:** [backend/src/modules/employee-details/](../backend/src/modules/employee-details): [employee-details.routes.ts](../backend/src/modules/employee-details/employee-details.routes.ts), [employee-details.service.ts](../backend/src/modules/employee-details/employee-details.service.ts), [employee-details.dto.ts](../backend/src/modules/employee-details/employee-details.dto.ts); shared BD rules in [utils/bdFields.ts](../backend/src/utils/bdFields.ts)
- **Frontend:** [components/employee/EmployeeBdDetails.tsx](../frontend/src/components/employee/EmployeeBdDetails.tsx), [components/bd/BdStudentFields.tsx](../frontend/src/components/bd/BdStudentFields.tsx) (student form section), [components/bd/StudentBdDetails.tsx](../frontend/src/components/bd/StudentBdDetails.tsx) (student profile), [lib/bdFields.ts](../frontend/src/lib/bdFields.ts), Bangla in [i18n/bn.bdFields.ts](../frontend/src/i18n/bn.bdFields.ts)
- **DB models:** `EmployeeDetail` (new); BD columns on `Student`, `Guardian`, `Institution`, `Subject`, `SubjectOffering`, `ExamResult`, `FeeCategory`, `LeaveType`, `PayrollRecord`, `HifzEnrollment`
- **Permission key:** `staff` (NID: admin or staff edit; bank: admin or staff approve; parents' NIDs on students: admin or guardians edit)
- **Tests:** [track-d-bd-fields.test.ts](../backend/tests/track-d-bd-fields.test.ts)

### Staff/teacher record page (Track E)

- **App URL:** /staff/:userId (linked from names and "View record" on /teacher/details, /staff and the /hr staff tab); student page /students/:id gets an "Associations" panel
- **API:** `/api/v1/staff-record` (`GET /:userId`, `GET /students/:studentId/associations`)
- **Backend:** [backend/src/modules/staff-record/](../backend/src/modules/staff-record): [staff-record.routes.ts](../backend/src/modules/staff-record/staff-record.routes.ts), [staff-record.controller.ts](../backend/src/modules/staff-record/staff-record.controller.ts), [staff-record.service.ts](../backend/src/modules/staff-record/staff-record.service.ts), [logic.ts](../backend/src/modules/staff-record/logic.ts) (access rules, attendance summary, leave balance, timetable grouping)
- **Frontend:** [pages/staff/record/StaffRecord.tsx](../frontend/src/pages/staff/record/StaffRecord.tsx), [pages/staff/record/StaffRecordTabs.tsx](../frontend/src/pages/staff/record/StaffRecordTabs.tsx), [pages/staff/record/staffRecord.api.ts](../frontend/src/pages/staff/record/staffRecord.api.ts), [pages/students/profile/AssociationsPanel.tsx](../frontend/src/pages/students/profile/AssociationsPanel.tsx), Bangla in [i18n/bn.recordPages.ts](../frontend/src/i18n/bn.recordPages.ts)
- **DB models (read only):** `User`, `Teacher`, `StaffProfile`, `EmployeeDetail`, `Section`, `TimetableSlot`, `StaffAttendance`, `LeaveRequest`, `LeaveType`, `PayrollRecord`, `FamilyStudent`, `GuardianStudent`, `AdmissionEnquiry`
- **Permission key:** `staff` (own record: any staff role; others: ADMIN or staff view; payroll: ADMIN or staff approve); associations: `students` view
- **Tests:** [track-e-record-pages.test.ts](../backend/tests/track-e-record-pages.test.ts)
- **Feature doc:** [docs/features/E-record-pages.md](features/E-record-pages.md)
- **Note:** The frontend route guard exempts `/staff/<id>` (not `/staff/roles`) in `lib/permissions.ts` routePerm, because teachers may open their own record; the server enforces the rest.

### Add teacher / teacher details

- **App URL:** /teacher/add, /teacher/details
- **API:** `/api/v1/users`
- **Backend:** [backend/src/modules/users/](../backend/src/modules/users): [user.routes.ts](../backend/src/modules/users/user.routes.ts), [user.service.ts](../backend/src/modules/users/user.service.ts)
- **Frontend:** [pages/teacher/AddNewTeacher.tsx](../frontend/src/pages/teacher/AddNewTeacher.tsx), [pages/teacher/TeacherDetails.tsx](../frontend/src/pages/teacher/TeacherDetails.tsx)
- **DB models:** `User`, `Teacher`
- **Permission key:** `staff`
- **Tests:** [users-tenant-isolation.test.ts](../backend/tests/users-tenant-isolation.test.ts)
- **Note:** Teacher pages call the generic /users API directly (apiClient), no dedicated teacher module.

### Staff attendance (register, report, my attendance)

- **App URL:** /staff-attendance, /staff-attendance/me
- **API:** `/api/v1/staff-attendance`
- **Backend:** [backend/src/modules/staff-attendance/](../backend/src/modules/staff-attendance): [staff-attendance.routes.ts](../backend/src/modules/staff-attendance/staff-attendance.routes.ts), [staff-attendance.service.ts](../backend/src/modules/staff-attendance/staff-attendance.service.ts), [staff-attendance.logic.ts](../backend/src/modules/staff-attendance/staff-attendance.logic.ts), [staff-attendance.repository.ts](../backend/src/modules/staff-attendance/staff-attendance.repository.ts)
- **Frontend:** [pages/staff-attendance/StaffAttendancePage.tsx](../frontend/src/pages/staff-attendance/StaffAttendancePage.tsx), [pages/staff-attendance/StaffAttendanceRegister.tsx](../frontend/src/pages/staff-attendance/StaffAttendanceRegister.tsx), [pages/staff-attendance/StaffAttendanceReport.tsx](../frontend/src/pages/staff-attendance/StaffAttendanceReport.tsx), [pages/staff-attendance/MyStaffAttendance.tsx](../frontend/src/pages/staff-attendance/MyStaffAttendance.tsx)
- **DB models:** `StaffAttendance`, `StaffProfile`
- **Tests:** [attendance-qr-payroll-logic.test.ts](../backend/tests/attendance-qr-payroll-logic.test.ts)
- **Note:** Role-gated only (no rights() key); old /attendance/staff URL redirects here; QR check-ins can feed it.

### HR and payroll (staff profiles, salary, payslips)

- **App URL:** /hr
- **API:** `/api/v1/hr`
- **Backend:** [backend/src/modules/hr/](../backend/src/modules/hr): [hr.routes.ts](../backend/src/modules/hr/hr.routes.ts), [hr.service.ts](../backend/src/modules/hr/hr.service.ts), [hr.repository.ts](../backend/src/modules/hr/hr.repository.ts), [payslip.logic.ts](../backend/src/modules/hr/payslip.logic.ts)
- **Frontend:** [pages/hr/HrPayrollManagement.tsx](../frontend/src/pages/hr/HrPayrollManagement.tsx), [pages/hr/PayrollTab.tsx](../frontend/src/pages/hr/PayrollTab.tsx), [pages/hr/StaffTab.tsx](../frontend/src/pages/hr/StaffTab.tsx), [pages/hr/SalaryComponentsTab.tsx](../frontend/src/pages/hr/SalaryComponentsTab.tsx), [pages/hr/PayslipPrint.tsx](../frontend/src/pages/hr/PayslipPrint.tsx)
- **DB models:** `StaffProfile`, `PayrollRecord`, `SalaryComponent`, `StaffSalaryComponent`
- **Permission key:** `staff (approve = pay salaries)`
- **Tests:** [hr.dto.test.ts](../backend/tests/hr.dto.test.ts), [attendance-qr-payroll-logic.test.ts](../backend/tests/attendance-qr-payroll-logic.test.ts), [authorization.test.ts](../backend/tests/authorization.test.ts)
- **Note:** Salary components tab talks to a separate module (/api/v1/payroll-components); paying salary may post to the ledger (T8).

### Leave (types, requests, approvals, report)

- **App URL:** /leave/requests, /leave/student, /leave/settings, /leave/report
- **API:** `/api/v1/leave`
- **Backend:** [backend/src/modules/leave/](../backend/src/modules/leave): [leave.routes.ts](../backend/src/modules/leave/leave.routes.ts), [leave.service.ts](../backend/src/modules/leave/leave.service.ts), [leave.repository.ts](../backend/src/modules/leave/leave.repository.ts)
- **Frontend:** [pages/leave/LeaveRequestManagement.tsx](../frontend/src/pages/leave/LeaveRequestManagement.tsx), [pages/leave/MyLeaveRequests.tsx](../frontend/src/pages/leave/MyLeaveRequests.tsx), [pages/leave/LeaveSettings.tsx](../frontend/src/pages/leave/LeaveSettings.tsx), [pages/leave/LeaveReport.tsx](../frontend/src/pages/leave/LeaveReport.tsx)
- **DB models:** `LeaveType`, `LeaveRequest`
- **Note:** No backend tests; role-gated only (ADMIN manages, staff/students self-serve); /leave redirects to /leave/requests.

### User accounts (create/edit users, change password)

- **App URL:** /users
- **API:** `/api/v1/users`
- **Backend:** [backend/src/modules/users/](../backend/src/modules/users): [user.routes.ts](../backend/src/modules/users/user.routes.ts), [user.service.ts](../backend/src/modules/users/user.service.ts), [user.repository.ts](../backend/src/modules/users/user.repository.ts)
- **Frontend:** [pages/users/Users.tsx](../frontend/src/pages/users/Users.tsx), [pages/users/UserFormDrawer.tsx](../frontend/src/pages/users/UserFormDrawer.tsx), [pages/users/UserFormFields.tsx](../frontend/src/pages/users/UserFormFields.tsx)
- **DB models:** `User`
- **Permission key:** `staff`
- **Tests:** [users-tenant-isolation.test.ts](../backend/tests/users-tenant-isolation.test.ts), [permissions.test.ts](../backend/tests/permissions.test.ts)
- **Note:** 'staff' permission is non-elevatable so nobody can grant themselves admin login.

### Approve self sign-ups (pending registrations)

- **App URL:** /users
- **API:** `/api/v1/users/pending-registrations`
- **Backend:** [backend/src/modules/users/](../backend/src/modules/users): [registration-approval.service.ts](../backend/src/modules/users/registration-approval.service.ts), [user.routes.ts](../backend/src/modules/users/user.routes.ts)
- **Frontend:** [pages/users/PendingRegistrations.tsx](../frontend/src/pages/users/PendingRegistrations.tsx)
- **DB models:** `User`
- **Permission key:** `staff (approve)`
- **Note:** Shown on the admin dashboard too; sign-up itself is in modules/auth (/auth/register).

### Roles and permissions editor (custom roles, per-user access)

- **App URL:** /settings?tab=permissions
- **API:** `/api/v1/permissions, /api/v1/me`
- **Backend:** [backend/src/modules/permissions/](../backend/src/modules/permissions): [permissions.catalog.ts](../backend/src/modules/permissions/permissions.catalog.ts), [permissions.routes.ts](../backend/src/modules/permissions/permissions.routes.ts), [permissions.service.ts](../backend/src/modules/permissions/permissions.service.ts), [permissions.access.ts](../backend/src/modules/permissions/permissions.access.ts), [permission.middleware.ts](../backend/src/middleware/permission.middleware.ts)
- **Frontend:** [pages/settings/permissions/PermissionsTab.tsx](../frontend/src/pages/settings/permissions/PermissionsTab.tsx), [pages/settings/permissions/UserAccessSection.tsx](../frontend/src/pages/settings/permissions/UserAccessSection.tsx), [lib/permissions.ts](../frontend/src/lib/permissions.ts)
- **DB models:** `RoleRights`, `CustomRole`, `UserBranch`, `Permission`
- **Permission key:** `(defines all keys)`
- **Tests:** [permissions-logic.test.ts](../backend/tests/permissions-logic.test.ts), [permissions.test.ts](../backend/tests/permissions.test.ts), [t6-fees-permissions.test.ts](../backend/tests/t6-fees-permissions.test.ts)
- **Feature doc:** [docs/features/T6-permissions-branches.md](features/T6-permissions-branches.md)
- **Note:** Adding a feature key means editing BOTH permissions.catalog.ts and frontend/src/lib/permissions.ts in same order; the route-walker test fails if defaults drift.

### Branches (multi-campus) and branch scoping

- **App URL:** /settings?tab=branches
- **API:** `/api/v1/branches`
- **Backend:** [backend/src/modules/branches/](../backend/src/modules/branches): [branch.routes.ts](../backend/src/modules/branches/branch.routes.ts), [branch.service.ts](../backend/src/modules/branches/branch.service.ts), [branch.scope.ts](../backend/src/modules/branches/branch.scope.ts), [branch.repository.ts](../backend/src/modules/branches/branch.repository.ts)
- **Frontend:** [pages/settings/tabs/BranchesTab.tsx](../frontend/src/pages/settings/tabs/BranchesTab.tsx)
- **DB models:** `Branch`, `UserBranch`
- **Permission key:** `settings`
- **Tests:** [branches-scope.test.ts](../backend/tests/branches-scope.test.ts), [timetable-branch-resolution.test.ts](../backend/tests/timetable-branch-resolution.test.ts)
- **Feature doc:** [docs/features/T6-permissions-branches.md](features/T6-permissions-branches.md)
- **Note:** branch.scope.ts is used by other modules (students etc.) to filter data — changing it affects many lists.

### School profile and settings

- **App URL:** /settings?tab=profile
- **API:** `/api/v1/institution (/settings, /website)`
- **Backend:** [backend/src/modules/institution/](../backend/src/modules/institution): [institution.routes.ts](../backend/src/modules/institution/institution.routes.ts), [institution.service.ts](../backend/src/modules/institution/institution.service.ts), [institution.settings.ts](../backend/src/modules/institution/institution.settings.ts)
- **Frontend:** [pages/settings/Settings.tsx](../frontend/src/pages/settings/Settings.tsx), [pages/settings/tabs/InstitutionProfileTab.tsx](../frontend/src/pages/settings/tabs/InstitutionProfileTab.tsx), [pages/settings/tabs/BrandingTab.tsx](../frontend/src/pages/settings/tabs/BrandingTab.tsx), [pages/settings/tabs/InstitutionDefaultsCard.tsx](../frontend/src/pages/settings/tabs/InstitutionDefaultsCard.tsx)
- **DB models:** `Institution`
- **Permission key:** `settings (writes only)`
- **Tests:** [institution-profile.test.ts](../backend/tests/institution-profile.test.ts)
- **Note:** Settings.tsx shows different tab sets for admins vs other roles; tab ids are the TabId union at top of Settings.tsx.

### Module switches (turn features on/off per school)

- **App URL:** /settings?tab=modules
- **API:** `/api/v1/institution/modules`
- **Backend:** [backend/src/modules/institution/](../backend/src/modules/institution): [modules.registry.ts](../backend/src/modules/institution/modules.registry.ts), [modules.service.ts](../backend/src/modules/institution/modules.service.ts), [modules.controller.ts](../backend/src/modules/institution/modules.controller.ts), [requireModule.middleware.ts](../backend/src/middleware/requireModule.middleware.ts)
- **Frontend:** [pages/settings/tabs/ModulesTab.tsx](../frontend/src/pages/settings/tabs/ModulesTab.tsx), [lib/modules.ts](../frontend/src/lib/modules.ts)
- **DB models:** `Institution`
- **Module switch:** `(defines all keys)`
- **Permission key:** `settings`
- **Tests:** [module-switches.test.ts](../backend/tests/module-switches.test.ts)
- **Feature doc:** [docs/features/T0-module-switches.md](features/T0-module-switches.md)
- **Note:** New module key = add to modules.registry.ts + frontend lib/modules.ts, then requireModule() on routes and module= on ProtectedRoute in App.tsx.

### Super-admin: manage institutions (tenants)

- **App URL:** /super-admin/institutions
- **API:** `/api/v1/institution`
- **Backend:** [backend/src/modules/institution/](../backend/src/modules/institution): [institution.routes.ts](../backend/src/modules/institution/institution.routes.ts), [institution.service.ts](../backend/src/modules/institution/institution.service.ts), [institution.repository.ts](../backend/src/modules/institution/institution.repository.ts)
- **Frontend:** [pages/AdminDashboard.tsx](../frontend/src/pages/AdminDashboard.tsx), [pages/dashboards/SuperAdminDashboard.tsx](../frontend/src/pages/dashboards/SuperAdminDashboard.tsx)
- **DB models:** `Institution`
- **Tests:** [super-admin-support-session.test.ts](../backend/tests/super-admin-support-session.test.ts)
- **Note:** SUPER_ADMIN routes are the top half of institution.routes.ts (before the tenant router.use at line ~122).

### School groups (trusts / chains: numbers-only group dashboard)

- **App URL:** /super-admin/school-groups (create, invite, members); /school-groups (member dashboard); invitation card at the top of Settings → Institution profile (school ADMIN accepts / declines / leaves)
- **Backend:** [backend/src/modules/school-groups/](../backend/src/modules/school-groups): [schoolGroups.routes.ts](../backend/src/modules/school-groups/schoolGroups.routes.ts), [schoolGroups.service.ts](../backend/src/modules/school-groups/schoolGroups.service.ts), [schoolGroups.logic.ts](../backend/src/modules/school-groups/schoolGroups.logic.ts), [schoolGroups.dto.ts](../backend/src/modules/school-groups/schoolGroups.dto.ts); mounted in app.ts
- **Frontend:** [pages/school-groups/GroupDashboardPage.tsx](../frontend/src/pages/school-groups/GroupDashboardPage.tsx), [schoolGroups.api.ts](../frontend/src/pages/school-groups/schoolGroups.api.ts); consent card in Settings.tsx; Bangla in `i18n/bn.schoolGroups.ts`
- **DB models:** `SchoolGroup`, `SchoolGroupInstitution` (status INVITED / ACCEPTED / DECLINED / LEFT / REMOVED), `SchoolGroupMember`
- **Access:** no module switch or T6 key; consent per school (ADMIN only, never super admin or support session); dashboard membership-gated, only ACCEPTED schools are read
- **Tests:** [school-groups.test.ts](../backend/tests/school-groups.test.ts)
- **Feature doc:** [features/school-groups.md](features/school-groups.md)

### New school applications (public apply + super-admin approve)

- **App URL:** /apply (public), /super-admin/applications
- **API:** `/api/v1/institution-applications`
- **Backend:** [backend/src/modules/institution-application/](../backend/src/modules/institution-application): [institution-application.routes.ts](../backend/src/modules/institution-application/institution-application.routes.ts), [institution-application.service.ts](../backend/src/modules/institution-application/institution-application.service.ts), [institution-application.repository.ts](../backend/src/modules/institution-application/institution-application.repository.ts)
- **Frontend:** [pages/public/ApplyInstitution.tsx](../frontend/src/pages/public/ApplyInstitution.tsx), [pages/superadmin/InstitutionApplications.tsx](../frontend/src/pages/superadmin/InstitutionApplications.tsx)
- **DB models:** `InstitutionApplication`, `Institution`
- **Note:** No tests; two apply limiters in app.ts (one for unauthorized emails); approval creates the tenant.

### Authorized emails (allow-list for school sign-up)

- **App URL:** /super-admin/authorized-emails
- **API:** `/api/v1/authorized-emails`
- **Backend:** [backend/src/modules/authorized-email/](../backend/src/modules/authorized-email): [authorized-email.routes.ts](../backend/src/modules/authorized-email/authorized-email.routes.ts), [authorized-email.service.ts](../backend/src/modules/authorized-email/authorized-email.service.ts), [authorized-email.repository.ts](../backend/src/modules/authorized-email/authorized-email.repository.ts)
- **Frontend:** [pages/superadmin/AuthorizedEmails.tsx](../frontend/src/pages/superadmin/AuthorizedEmails.tsx)
- **DB models:** `AuthorizedEmail`
- **Note:** SUPER_ADMIN only; checked by institution-application apply flow.

### Properties / custom fields on every object (T17: definitions, groups, values, activity timeline)

- **App URL:** /settings/properties (old /settings/custom-fields redirects)
- **API:** `/api/v1/properties` (new), `/api/v1/custom-fields` (old shapes, runs on the engine)
- **Backend:** [backend/src/modules/custom-fields/](../backend/src/modules/custom-fields): [properties.logic.ts](../backend/src/modules/custom-fields/properties.logic.ts), [properties.entities.ts](../backend/src/modules/custom-fields/properties.entities.ts), [properties.service.ts](../backend/src/modules/custom-fields/properties.service.ts), [properties.routes.ts](../backend/src/modules/custom-fields/properties.routes.ts), [properties.dto.ts](../backend/src/modules/custom-fields/properties.dto.ts), [customFields.routes.ts](../backend/src/modules/custom-fields/customFields.routes.ts), [customFields.service.ts](../backend/src/modules/custom-fields/customFields.service.ts)
- **Frontend:** [pages/settings/properties/PropertiesSettings.tsx](../frontend/src/pages/settings/properties/PropertiesSettings.tsx), [pages/settings/properties/PropertyEditor.tsx](../frontend/src/pages/settings/properties/PropertyEditor.tsx), [components/properties/](../frontend/src/components/properties) (PropertyInput, PropertyFieldsForm, PropertyValuesView, ActivityTimeline, ManagePropertiesLink, PropertyColumns), [lib/properties.ts](../frontend/src/lib/properties.ts), [lib/properties.api.ts](../frontend/src/lib/properties.api.ts)
- **DB models:** `CustomFieldDefinition`, `PropertyGroup`, `RecordActivity`; `customFields` JSON on 26 object models
- **Permission key:** `properties` (managing); values follow each object's own rights plus per-property view/edit roles
- **Tests:** [properties-logic.test.ts](../backend/tests/properties-logic.test.ts), [properties.test.ts](../backend/tests/properties.test.ts), [enquiries-custom-fields-logic.test.ts](../backend/tests/enquiries-custom-fields-logic.test.ts), [frontend lib/__tests__/properties-logic.test.ts](../frontend/src/lib/__tests__/properties-logic.test.ts)
- **Feature doc:** [docs/features/T17-properties.md](features/T17-properties.md)
- **Note:** Student, guardian, enquiry, staff and teacher APIs accept and return `customFields`; every other object uses `PATCH /properties/:entity/:id/values`. Add an object in properties.entities.ts.

### ID cards (design templates, generate, my card, verify)

- **App URL:** /id-cards/builder, /id-cards/designer, /id-cards/generate, /id-cards/mine, /verify/:token
- **API:** `/api/v1/id-cards`
- **Backend:** [backend/src/modules/idcards/](../backend/src/modules/idcards): [idcard.routes.ts](../backend/src/modules/idcards/idcard.routes.ts), [idcard.public.routes.ts](../backend/src/modules/idcards/idcard.public.routes.ts), [idcard.service.ts](../backend/src/modules/idcards/idcard.service.ts), [idcard.pdf.ts](../backend/src/modules/idcards/idcard.pdf.ts)
- **Frontend:** [pages/idcards/IdCardTemplateBuilder.tsx](../frontend/src/pages/idcards/IdCardTemplateBuilder.tsx), [pages/idcards/IdCardDesigner.tsx](../frontend/src/pages/idcards/IdCardDesigner.tsx), [pages/idcards/IdCardGenerate.tsx](../frontend/src/pages/idcards/IdCardGenerate.tsx), [pages/idcards/MyIdCard.tsx](../frontend/src/pages/idcards/MyIdCard.tsx), [pages/idcards/VerifyIdCard.tsx](../frontend/src/pages/idcards/VerifyIdCard.tsx)
- **DB models:** `IdCardTemplate`, `IdCard`
- **Note:** No tests; public verify router mounted before the authed one on the same prefix; PDF layout in idcard.pdf.ts.

### QR check-in (kiosk scan, QR codes, my QR)

- **App URL:** /qr/kiosk, /qr/codes, /qr/me
- **API:** `/api/v1/qr`
- **Backend:** [backend/src/modules/qr-checkin/](../backend/src/modules/qr-checkin): [qr.routes.ts](../backend/src/modules/qr-checkin/qr.routes.ts), [qr.service.ts](../backend/src/modules/qr-checkin/qr.service.ts), [qr.token.ts](../backend/src/modules/qr-checkin/qr.token.ts), [qr.repository.ts](../backend/src/modules/qr-checkin/qr.repository.ts)
- **Frontend:** [pages/qr/QrKioskPage.tsx](../frontend/src/pages/qr/QrKioskPage.tsx), [pages/qr/QrCodesPage.tsx](../frontend/src/pages/qr/QrCodesPage.tsx), [pages/qr/MyQrCode.tsx](../frontend/src/pages/qr/MyQrCode.tsx), [pages/qr/useQrCamera.ts](../frontend/src/pages/qr/useQrCamera.ts)
- **DB models:** `QrCheckIn`, `StaffAttendance`, `Attendance`
- **Tests:** [attendance-qr-payroll-logic.test.ts](../backend/tests/attendance-qr-payroll-logic.test.ts)
- **Note:** Scans write attendance records, so changes ripple into student/staff attendance reports.

### Dashboards (admin, teacher, guardian, student, accountant etc.)

- **App URL:** / (DashboardRouter picks by role), /teacher
- **API:** `/api/v1/reports (/admin-overview)`
- **Backend:** [backend/src/modules/reports/](../backend/src/modules/reports): [reports.routes.ts](../backend/src/modules/reports/reports.routes.ts)
- **Frontend:** [pages/AdminDashboard.tsx](../frontend/src/pages/AdminDashboard.tsx), [pages/TeacherDashboard.tsx](../frontend/src/pages/TeacherDashboard.tsx), [pages/GuardianDashboard.tsx](../frontend/src/pages/GuardianDashboard.tsx), [pages/dashboards](../frontend/src/pages/dashboards)
- **Permission key:** `reports`
- **Tests:** [reports-analytics-logic.test.ts](../backend/tests/reports-analytics-logic.test.ts)
- **Note:** DashboardRouter in App.tsx chooses page by role; AdminDashboard.tsx then branches to dashboards/*Dashboard.tsx; dashboards also pull leave and pending-registration data.

### Principal "Today" screen

- **App URL:** /today (ADMIN; also on top of the ADMIN dashboard)
- **API:** `/api/v1/today (GET /summary: every counter in one call)`; the AI cards still call `/api/v1/ai/risk-scoring` and `/api/v1/ai/attendance-patterns`
- **Backend:** [backend/src/modules/today/](../backend/src/modules/today): [today.routes.ts](../backend/src/modules/today/today.routes.ts), [today.service.ts](../backend/src/modules/today/today.service.ts)
- **Frontend:** [pages/today/TodayPage.tsx](../frontend/src/pages/today/TodayPage.tsx), [pages/today/TodayCards.tsx](../frontend/src/pages/today/TodayCards.tsx), [pages/today/today.api.ts](../frontend/src/pages/today/today.api.ts), [pages/today/today.logic.ts](../frontend/src/pages/today/today.logic.ts)
- **DB models (read only):** `Invoice`, `Payment`, `Family`, `FamilyStudent`, `StudentFeeSubmission`, `FeeDiscountRequest`, `Attendance`, `LeaveRequest`, `AdmissionEnquiry`, `CrmTask`, `Student`, `User`
- **Permission key:** none of its own; route is SUPER_ADMIN/ADMIN, and each section repeats its source route's roles + T6 right (`feeDues`, `fees` approve, `reports`, `admissions`, `feeAdjustments`, `students`, `staff`)
- **Tests:** [today-followups.test.ts](../backend/tests/today-followups.test.ts), [today-logic.test.ts](../frontend/src/pages/today/__tests__/today-logic.test.ts)
- **Feature doc:** [docs/features/today-followups.md](features/today-followups.md)
- **Note:** Overdue students/families reuse `duesCte` from fee-dues/dues.service.ts — change the dues definition there, not here. The TrxID card links to `/fees?tab=trxids` (InvoiceList reads `?tab=trxids`).

### First-time setup wizard (onboarding checklist)

- **App URL:** /onboarding/setup, /onboarding/quick-start (Day 1 quick start)
- **API:** `/api/v1/saas/onboarding`, `/api/v1/saas/quick-start` (GET templates + counts, POST `{ template, tuitionAmount? }`)
- **Backend:** [backend/src/modules/saas/](../backend/src/modules/saas): [saas.routes.ts](../backend/src/modules/saas/saas.routes.ts), [onboarding.logic.ts](../backend/src/modules/saas/onboarding.logic.ts) (step order), [quickStart.templates.ts](../backend/src/modules/saas/quickStart.templates.ts) (school / madrasa / coaching templates + planner), [quickStart.service.ts](../backend/src/modules/saas/quickStart.service.ts)
- **Frontend:** [pages/onboarding/SetupWizard.tsx](../frontend/src/pages/onboarding/SetupWizard.tsx), "Your first day" card in [pages/dashboards/SchoolAdminDashboard.tsx](../frontend/src/pages/dashboards/SchoolAdminDashboard.tsx), [pages/onboarding/QuickStart.tsx](../frontend/src/pages/onboarding/QuickStart.tsx), [pages/onboarding/quickStart.logic.ts](../frontend/src/pages/onboarding/quickStart.logic.ts), [components/saas/saas.api.ts](../frontend/src/components/saas/saas.api.ts), Bangla in [i18n/bn.quickstart.ts](../frontend/src/i18n/bn.quickstart.ts)
- **DB models:** `OnboardingProgress`; quick start writes `Class`, `Section`, `Subject`, `SubjectOffering`, `FeeCategory`, `AcademicYear`, `Institution.institutionType`
- **Tests:** [saas-logic.test.ts](../backend/tests/saas-logic.test.ts), [dayone-quickstart-logic.test.ts](../backend/tests/dayone-quickstart-logic.test.ts), [dayone-quickstart-api.test.ts](../backend/tests/dayone-quickstart-api.test.ts), [quickstart-logic.test.ts](../frontend/src/pages/onboarding/__tests__/quickstart-logic.test.ts) (self-running)
- **Doc:** [features/day-one.md](features/day-one.md)
- **Note:** Backend lives in modules/saas, not an onboarding module; checklist items deep-link to /settings?tab=... Template keys live in both quickStart.templates.ts (backend) and quickStart.logic.ts (frontend); change both. The quick-start POST is idempotent (per-school advisory lock, skips existing names case-insensitively).

## Communication & website

### Direct messages (one-to-one chat)

- **App URL:** /messages
- **API:** `/api/v1/messages`
- **Backend:** [backend/src/modules/messages/](../backend/src/modules/messages): [messages.routes.ts](../backend/src/modules/messages/messages.routes.ts), [messages.service.ts](../backend/src/modules/messages/messages.service.ts), [messages.controller.ts](../backend/src/modules/messages/messages.controller.ts), [messages.repository.ts](../backend/src/modules/messages/messages.repository.ts), [messages.policy.ts](../backend/src/modules/messages/messages.policy.ts) (who may message whom)
- **Frontend:** [pages/communication/Messages.tsx](../frontend/src/pages/communication/Messages.tsx), [pages/communication/ConversationList.tsx](../frontend/src/pages/communication/ConversationList.tsx), [pages/communication/MessageThread.tsx](../frontend/src/pages/communication/MessageThread.tsx), [pages/communication/NewChatModal.tsx](../frontend/src/pages/communication/NewChatModal.tsx), [pages/communication/messages.queries.ts](../frontend/src/pages/communication/messages.queries.ts)
- **DB models:** `Message`
- **Note:** Only 4 routes (list, conversations, history, send); no tests and no rights() gate.

### Notice board

- **App URL:** /notices
- **API:** `/api/v1/notices`
- **Backend:** [backend/src/modules/notices/](../backend/src/modules/notices): [notices.routes.ts](../backend/src/modules/notices/notices.routes.ts), [notices.service.ts](../backend/src/modules/notices/notices.service.ts), [notices.controller.ts](../backend/src/modules/notices/notices.controller.ts), [notices.repository.ts](../backend/src/modules/notices/notices.repository.ts)
- **Frontend:** [pages/notices/NoticeBoard.tsx](../frontend/src/pages/notices/NoticeBoard.tsx), [pages/notices/NoticeFormModal.tsx](../frontend/src/pages/notices/NoticeFormModal.tsx), [pages/notices/notices.queries.ts](../frontend/src/pages/notices/notices.queries.ts)
- **DB models:** `Notice`
- **Permission key:** `notices`
- **Note:** Notices also appear on the public website (notice detail is in the sites public router).

### Web push notifications + Android app (TWA)

- **App URL:** opt-in card under the header after sign-in; /settings?tab=notifications (device switch + Push column); public /delete-account
- **API:** `/api/v1/push` (public-key, subscribe, unsubscribe)
- **Backend:** [backend/src/modules/push/](../backend/src/modules/push): [push.routes.ts](../backend/src/modules/push/push.routes.ts), [push.service.ts](../backend/src/modules/push/push.service.ts), [push.dto.ts](../backend/src/modules/push/push.dto.ts), [push.controller.ts](../backend/src/modules/push/push.controller.ts); channel [push.channel.ts](../backend/src/modules/notifications/channels/push.channel.ts); `withPush()` in [notifications.service.ts](../backend/src/modules/notifications/notifications.service.ts)
- **Frontend:** [pwa/usePush.ts](../frontend/src/pwa/usePush.ts), [pwa/push.logic.ts](../frontend/src/pwa/push.logic.ts), [pwa/push.api.ts](../frontend/src/pwa/push.api.ts), [components/push/PushOptInCard.tsx](../frontend/src/components/push/PushOptInCard.tsx), [components/push/PushDeviceToggle.tsx](../frontend/src/components/push/PushDeviceToggle.tsx), [public/push-sw.js](../frontend/public/push-sw.js), [public/.well-known/assetlinks.json](../frontend/public/.well-known/assetlinks.json), [i18n/bn.push.ts](../frontend/src/i18n/bn.push.ts)
- **Android:** [android/](../android) (Bubblewrap TWA, `com.peoplenit.sms`), [scripts/android-generate.cjs](../scripts/android-generate.cjs), icons [scripts/make-icons.cjs](../scripts/make-icons.cjs)
- **DB models:** `PushSubscription` (+ `NotificationChannel.PUSH`)
- **Module / permission:** module `push_notifications` (on by default); no T6 key (personal device setting)
- **Tests:** [push-subscriptions.test.ts](../backend/tests/push-subscriptions.test.ts), [push-channel.test.ts](../backend/tests/push-channel.test.ts), [push-notify.test.ts](../backend/tests/push-notify.test.ts), [pwa/__tests__/push.test.ts](../frontend/src/pwa/__tests__/push.test.ts) (self-running via esbuild)
- **Docs:** [features/push-and-android.md](features/push-and-android.md), [android/PLAY_STORE.md](android/PLAY_STORE.md), [deploy/ALWAYS_ON.md](deploy/ALWAYS_ON.md)

### In-app notifications bell and delivery engine (in-app / email / SMS channels)

- **App URL:** (bell in top header)
- **API:** `/api/v1/notifications`
- **Backend:** [backend/src/modules/notifications/](../backend/src/modules/notifications): [notifications.routes.ts](../backend/src/modules/notifications/notifications.routes.ts), [notifications.service.ts](../backend/src/modules/notifications/notifications.service.ts), [renderer.ts](../backend/src/modules/notifications/renderer.ts), [index.ts](../backend/src/modules/notifications/channels/index.ts), [email.channel.ts](../backend/src/modules/notifications/channels/email.channel.ts), [sms.channel.ts](../backend/src/modules/notifications/channels/sms.channel.ts), [inApp.channel.ts](../backend/src/modules/notifications/channels/inApp.channel.ts)
- **Frontend:** [components/Layout/Header.tsx](../frontend/src/components/Layout/Header.tsx), [api/notifications.api.ts](../frontend/src/api/notifications.api.ts)
- **DB models:** `Notification`, `NotificationDelivery`
- **Tests:** [notifications.test.ts](../backend/tests/notifications.test.ts), [reminder-notifications.test.ts](../backend/tests/reminder-notifications.test.ts), [billing-notifications.test.ts](../backend/tests/billing-notifications.test.ts), [p2b-guardian-notify.test.ts](../backend/tests/p2b-guardian-notify.test.ts)
- **Note:** Every other module calls notify() from here, so a change here affects fees, billing, appointments, etc. A fourth channel, PUSH, follows IN_APP for push-enabled types and is queued only for users with a live device (see Web push above).

### Notification preferences and message templates (Settings)

- **App URL:** /settings?tab=notifications and /settings?tab=email-templates
- **API:** `/api/v1/notifications/preferences, /api/v1/notifications/templates`
- **Backend:** [backend/src/modules/notifications/](../backend/src/modules/notifications): [notifications.routes.ts](../backend/src/modules/notifications/notifications.routes.ts), [templates.defaults.ts](../backend/src/modules/notifications/templates.defaults.ts), [notifications.service.ts](../backend/src/modules/notifications/notifications.service.ts)
- **Frontend:** [pages/settings/tabs/NotificationsTab.tsx](../frontend/src/pages/settings/tabs/NotificationsTab.tsx), [pages/settings/tabs/EmailTemplatesTab.tsx](../frontend/src/pages/settings/tabs/EmailTemplatesTab.tsx), [pages/settings/settings.queries.ts](../frontend/src/pages/settings/settings.queries.ts)
- **DB models:** `NotificationTemplate`, `NotificationPreference`
- **Tests:** [notification-templates-completeness.test.ts](../backend/tests/notification-templates-completeness.test.ts)
- **Note:** Adding a new notification type needs a default in templates.defaults.ts or the completeness test fails.

### Custom notifications (admin broadcast to users)

- **App URL:** /custom-notifications
- **API:** `/api/v1/notifications/custom`
- **Backend:** [backend/src/modules/notifications/](../backend/src/modules/notifications): [custom.routes.ts](../backend/src/modules/notifications/custom.routes.ts)
- **Frontend:** [pages/communication/CustomNotifications.tsx](../frontend/src/pages/communication/CustomNotifications.tsx)
- **DB models:** `NotificationBroadcast`, `Notification`
- **Tests:** [fee-setup-website-system.test.ts](../backend/tests/fee-setup-website-system.test.ts)
- **Note:** Logic lives directly in custom.routes.ts (no separate service file); SUPER_ADMIN/ADMIN only.

### Transactional email engine (Brevo sending, templates, daily budget, bounce suppression, unsubscribe)

- **API:** `/api/v1/email (public: /webhooks/brevo, /unsubscribe)`
- **Backend:** [backend/src/modules/email/](../backend/src/modules/email): [sender.ts](../backend/src/modules/email/sender.ts), [transport.ts](../backend/src/modules/email/transport.ts), [budget.ts](../backend/src/modules/email/budget.ts), [suppression.ts](../backend/src/modules/email/suppression.ts), [unsubscribe.ts](../backend/src/modules/email/unsubscribe.ts), [layout.ts](../backend/src/modules/email/layout.ts), [registry.ts](../backend/src/modules/email/templates/registry.ts), [brevo.ts](../backend/src/modules/email/webhook/brevo.ts), [email.public.routes.ts](../backend/src/modules/email/email.public.routes.ts), [scheduler.ts](../backend/src/modules/email/scheduler.ts)
- **DB models:** `EmailLog`, `EmailSuppression`
- **Tests:** [email-budget.test.ts](../backend/tests/email-budget.test.ts), [email-layout.test.ts](../backend/tests/email-layout.test.ts), [email-suppression-webhook.test.ts](../backend/tests/email-suppression-webhook.test.ts), [email-template-registry.test.ts](../backend/tests/email-template-registry.test.ts), [email-transport-mode.test.ts](../backend/tests/email-transport-mode.test.ts), [email-unsubscribe.test.ts](../backend/tests/email-unsubscribe.test.ts), [p0-email-dedupe.test.ts](../backend/tests/p0-email-dedupe.test.ts)
- **Note:** New email types go in templates/*.templates.ts and must be registered in templates/registry.ts; public router is mounted before auth in app.ts.

### Email delivery portal (super admin: logs, suppressions, test send, template preview)

- **App URL:** /super-admin/email
- **API:** `/api/v1/email/admin`
- **Backend:** [backend/src/modules/email/](../backend/src/modules/email): [email.admin.routes.ts](../backend/src/modules/email/email.admin.routes.ts), [email.admin.controller.ts](../backend/src/modules/email/email.admin.controller.ts), [email.admin.service.ts](../backend/src/modules/email/email.admin.service.ts)
- **Frontend:** [pages/superadmin/EmailDeliveryPortal.tsx](../frontend/src/pages/superadmin/EmailDeliveryPortal.tsx)
- **DB models:** `EmailLog`, `EmailSuppression`
- **Note:** SUPER_ADMIN only; platform-wide, not per school.

### SMS / email campaigns and message groups

- **App URL:** /communication/campaigns
- **API:** `/api/v1/campaigns and /api/v1/message-groups`
- **Backend:** [backend/src/modules/campaigns/](../backend/src/modules/campaigns): [campaigns.routes.ts](../backend/src/modules/campaigns/campaigns.routes.ts), [campaigns.service.ts](../backend/src/modules/campaigns/campaigns.service.ts), [campaigns.audience.ts](../backend/src/modules/campaigns/campaigns.audience.ts), [campaigns.runner.ts](../backend/src/modules/campaigns/campaigns.runner.ts), [campaigns.scheduler.ts](../backend/src/modules/campaigns/campaigns.scheduler.ts), [campaigns.channels.ts](../backend/src/modules/campaigns/campaigns.channels.ts), [smsSegments.ts](../backend/src/modules/campaigns/smsSegments.ts)
- **Frontend:** [pages/communication/campaigns/CampaignsPage.tsx](../frontend/src/pages/communication/campaigns/CampaignsPage.tsx), [pages/communication/campaigns/CampaignComposer.tsx](../frontend/src/pages/communication/campaigns/CampaignComposer.tsx), [pages/communication/campaigns/GroupsTab.tsx](../frontend/src/pages/communication/campaigns/GroupsTab.tsx), [pages/communication/campaigns/campaigns.queries.ts](../frontend/src/pages/communication/campaigns/campaigns.queries.ts)
- **DB models:** `MessageCampaign`, `MessageGroup`, `MessageGroupMember`
- **Tests:** [campaigns-logic.test.ts](../backend/tests/campaigns-logic.test.ts)
- **Note:** SMS segment counting is duplicated in backend smsSegments.ts and frontend campaigns/smsSegments.ts, so change both; spends SMS credits (sms-credits module).

### List data tools: filters, saved views, bulk edit/delete, import wizard (Track G)

- **App URL:** /students, /parents, /admissions/enquiries (List tab)
- **API:** `/api/v1/data-tools` (views, `/:ENTITY/fields`, `/:ENTITY/bulk-update`, `/:ENTITY/bulk-delete`, `/STUDENT/import`); list GETs accept `?filters=&sortBy=&sortDir=`
- **Backend:** [backend/src/modules/data-tools/](../backend/src/modules/data-tools): [dataTools.fields.ts](../backend/src/modules/data-tools/dataTools.fields.ts), [dataTools.logic.ts](../backend/src/modules/data-tools/dataTools.logic.ts), [dataTools.service.ts](../backend/src/modules/data-tools/dataTools.service.ts), [dataTools.routes.ts](../backend/src/modules/data-tools/dataTools.routes.ts), [dataTools.list.ts](../backend/src/modules/data-tools/dataTools.list.ts), [dataTools.where.ts](../backend/src/modules/data-tools/dataTools.where.ts)
- **Frontend:** [components/datatools/](../frontend/src/components/datatools): ListToolsBar.tsx, FilterBuilder.tsx, BulkEditModal.tsx, ImportWizard.tsx, useListTools.ts, dataTools.ts, dataTools.api.ts; Bangla in [i18n/bn.dataTools.ts](../frontend/src/i18n/bn.dataTools.ts)
- **DB models:** `SavedView`; writes `RecordActivity`
- **Permission key:** the list's own (`students`, `guardians`, `admissions`); module `data_tools`
- **Tests:** [data-tools.test.ts](../backend/tests/data-tools.test.ts)
- **Feature doc:** [docs/features/TG-data-tools.md](features/TG-data-tools.md)
- **Note:** Adding a list = an entry in dataTools.fields.ts + `...ListToolsQueryShape` in its query DTO + `withTools()` in its repository + `listToolsOf()` in its controller. Student import reuses `validateBulkImportRows` from student.service.ts.

### Admission enquiries (list, status board, funnel, convert to application)

- **App URL:** /admissions/enquiries
- **API:** `/api/v1/enquiries`
- **Backend:** [backend/src/modules/enquiries/](../backend/src/modules/enquiries): [enquiries.routes.ts](../backend/src/modules/enquiries/enquiries.routes.ts), [enquiries.service.ts](../backend/src/modules/enquiries/enquiries.service.ts), [enquiries.logic.ts](../backend/src/modules/enquiries/enquiries.logic.ts), [enquiries.repository.ts](../backend/src/modules/enquiries/enquiries.repository.ts)
- **Frontend:** [pages/admissions/EnquiriesPage.tsx](../frontend/src/pages/admissions/EnquiriesPage.tsx), [pages/admissions/EnquiryList.tsx](../frontend/src/pages/admissions/EnquiryList.tsx), [pages/admissions/EnquiryDetailDrawer.tsx](../frontend/src/pages/admissions/EnquiryDetailDrawer.tsx), [pages/admissions/EnquiryFormModal.tsx](../frontend/src/pages/admissions/EnquiryFormModal.tsx), [pages/admissions/ConvertEnquiryModal.tsx](../frontend/src/pages/admissions/ConvertEnquiryModal.tsx), [pages/admissions/enquiries.queries.ts](../frontend/src/pages/admissions/enquiries.queries.ts)
- **DB models:** `AdmissionEnquiry`
- **Permission key:** `admissions`
- **Tests:** [enquiries-custom-fields-logic.test.ts](../backend/tests/enquiries-custom-fields-logic.test.ts), [crm.test.ts](../backend/tests/crm.test.ts)
- **Feature doc:** [docs/features/T4-crm.md](features/T4-crm.md)
- **Note:** Same page also hosts the T4 CRM extras; uses custom-fields module for extra form fields.

### Public admission enquiry form and application status check

- **App URL:** /admission-enquiry and /admission-status
- **API:** `/api/v1/admissions-public`
- **Backend:** [backend/src/modules/enquiries/](../backend/src/modules/enquiries): [enquiries.routes.ts](../backend/src/modules/enquiries/enquiries.routes.ts), [enquiries.controller.ts](../backend/src/modules/enquiries/enquiries.controller.ts)
- **Frontend:** [pages/admissions/PublicEnquiryPage.tsx](../frontend/src/pages/admissions/PublicEnquiryPage.tsx), [pages/admissions/ApplicationStatusPage.tsx](../frontend/src/pages/admissions/ApplicationStatusPage.tsx), [pages/admissions/publicAdmissions.ts](../frontend/src/pages/admissions/publicAdmissions.ts)
- **DB models:** `AdmissionEnquiry`
- **Note:** Unauthenticated; admissionsPublicRouter is defined in enquiries.routes.ts next to the admin router.

### Admissions CRM extras (pipeline stages, tasks, timeline, contacts, duplicates/merge, conversion report)

- **App URL:** /admissions/enquiries (tabs) and /admissions/tasks
- **API:** `/api/v1/crm`
- **Backend:** [backend/src/modules/crm/](../backend/src/modules/crm): [crm.routes.ts](../backend/src/modules/crm/crm.routes.ts), [crm.service.ts](../backend/src/modules/crm/crm.service.ts), [crm.logic.ts](../backend/src/modules/crm/crm.logic.ts), [crm.stages.ts](../backend/src/modules/crm/crm.stages.ts), [crm.scheduler.ts](../backend/src/modules/crm/crm.scheduler.ts), [crm.digest.ts](../backend/src/modules/crm/crm.digest.ts)
- **Frontend:** [pages/admissions/StageBoard.tsx](../frontend/src/pages/admissions/StageBoard.tsx), [pages/admissions/PipelineSettingsModal.tsx](../frontend/src/pages/admissions/PipelineSettingsModal.tsx), [pages/admissions/MyTasksPage.tsx](../frontend/src/pages/admissions/MyTasksPage.tsx), [pages/admissions/TaskList.tsx](../frontend/src/pages/admissions/TaskList.tsx), [pages/admissions/ContactsPanel.tsx](../frontend/src/pages/admissions/ContactsPanel.tsx), [pages/admissions/DuplicatesPanel.tsx](../frontend/src/pages/admissions/DuplicatesPanel.tsx), [pages/admissions/ConversionReport.tsx](../frontend/src/pages/admissions/ConversionReport.tsx), [pages/admissions/crm.api.ts](../frontend/src/pages/admissions/crm.api.ts), [pages/admissions/crm.logic.ts](../frontend/src/pages/admissions/crm.logic.ts)
- **DB models:** `CrmStage`, `CrmTask`, `CrmActivity`, `CrmContact`, `AdmissionEnquiry`
- **Permission key:** `admissions`
- **Tests:** [crm-logic.test.ts](../backend/tests/crm-logic.test.ts), [crm.test.ts](../backend/tests/crm.test.ts), [crm-logic.test.ts](../frontend/src/pages/admissions/__tests__/crm-logic.test.ts)
- **Feature doc:** [docs/features/T4-crm.md](features/T4-crm.md)
- **Note:** No module switch (every school); contacts can link to donors when Donations module is on.

### Platform sales leads and Request-a-demo form

- **App URL:** /request-demo and /super-admin/leads
- **API:** `/api/v1/leads`
- **Backend:** [backend/src/modules/lead/](../backend/src/modules/lead): [lead.routes.ts](../backend/src/modules/lead/lead.routes.ts), [lead.service.ts](../backend/src/modules/lead/lead.service.ts), [lead.controller.ts](../backend/src/modules/lead/lead.controller.ts), [lead.repository.ts](../backend/src/modules/lead/lead.repository.ts)
- **Frontend:** [pages/public/RequestDemo.tsx](../frontend/src/pages/public/RequestDemo.tsx), [pages/superadmin/Leads.tsx](../frontend/src/pages/superadmin/Leads.tsx), [api/lead.api.ts](../frontend/src/api/lead.api.ts)
- **DB models:** `Lead`
- **Note:** These are leads for the SaaS company, not school admissions. POST is public with no CAPTCHA; review is SUPER_ADMIN only.

### Parent-teacher appointments (slots, bookings, PTM days, reminders)

- **App URL:** /appointments and /settings?tab=appointments
- **API:** `/api/v1/appointments`
- **Backend:** [backend/src/modules/appointments/](../backend/src/modules/appointments): [appointments.routes.ts](../backend/src/modules/appointments/appointments.routes.ts), [appointments.service.ts](../backend/src/modules/appointments/appointments.service.ts), [appointments.logic.ts](../backend/src/modules/appointments/appointments.logic.ts), [appointments.reminders.ts](../backend/src/modules/appointments/appointments.reminders.ts), [appointments.scheduler.ts](../backend/src/modules/appointments/appointments.scheduler.ts)
- **Frontend:** [pages/appointments/AppointmentsPage.tsx](../frontend/src/pages/appointments/AppointmentsPage.tsx), [pages/appointments/StaffAppointments.tsx](../frontend/src/pages/appointments/StaffAppointments.tsx), [pages/appointments/FamilyAppointments.tsx](../frontend/src/pages/appointments/FamilyAppointments.tsx), [pages/appointments/AppointmentsSettingsTab.tsx](../frontend/src/pages/appointments/AppointmentsSettingsTab.tsx), [pages/appointments/StudentMeetingsTab.tsx](../frontend/src/pages/appointments/StudentMeetingsTab.tsx), [pages/appointments/appointments.api.ts](../frontend/src/pages/appointments/appointments.api.ts)
- **DB models:** `AppointmentSettings`, `AppointmentAvailability`, `AppointmentException`, `AppointmentPtmEvent`, `Appointment`
- **Module switch:** `appointments`
- **Tests:** [t9-appointments-logic.test.ts](../backend/tests/t9-appointments-logic.test.ts), [t9-appointments.test.ts](../backend/tests/t9-appointments.test.ts)
- **Feature doc:** [docs/features/T9-appointments.md](features/T9-appointments.md)
- **Note:** The only module in this area behind requireModule; frontend route also passes module="appointments".

### Class discussions (class/section feed, comments, moderation)

- **App URL:** /class-discussions (staff "Class discussions", students/guardians "My class"; "My class" button on the student dashboard)
- **API:** `/api/v1/class-discussions`
- **Backend:** [backend/src/modules/class-discussions/](../backend/src/modules/class-discussions): `classDiscussions.dto.ts`, `.logic.ts`, `.access.ts` (who may read/post), `.service.ts`, `.routes.ts`; file purpose `class_post` in [files.logic.ts](../backend/src/modules/files/files.logic.ts) + open check in [files.service.ts](../backend/src/modules/files/files.service.ts)
- **Frontend:** [pages/class-discussions/](../frontend/src/pages/class-discussions): `ClassFeedPage.tsx`, `PostCard.tsx`, `PostComposer.tsx`, `classDiscussions.api.ts`; Bangla in [bn.classDiscussions.ts](../frontend/src/i18n/bn.classDiscussions.ts)
- **DB models:** `ClassPost`, `ClassPostComment` (no FKs; ids tenant-checked in the service)
- **Module switch:** `class_discussions` (on by default); **Permission key:** `classDiscussions`; notification `CLASS_POST` (in-app + push)
- **Tests:** [class-discussions.test.ts](../backend/tests/class-discussions.test.ts)
- **Feature doc:** [features/class-discussions.md](features/class-discussions.md)

### Events calendar

- **App URL:** /events
- **API:** `/api/v1/events`
- **Backend:** [backend/src/modules/events/](../backend/src/modules/events): [event.routes.ts](../backend/src/modules/events/event.routes.ts), [event.service.ts](../backend/src/modules/events/event.service.ts), [event.controller.ts](../backend/src/modules/events/event.controller.ts), [event.repository.ts](../backend/src/modules/events/event.repository.ts)
- **RSVP + volunteers:** [rsvp.service.ts](../backend/src/modules/events/rsvp.service.ts), [rsvp.controller.ts](../backend/src/modules/events/rsvp.controller.ts), [rsvp.dto.ts](../backend/src/modules/events/rsvp.dto.ts); [RsvpPanel.tsx](../frontend/src/pages/events/RsvpPanel.tsx), [RsvpManagePanel.tsx](../frontend/src/pages/events/RsvpManagePanel.tsx); Bangla in [bn.eventRsvp.ts](../frontend/src/i18n/bn.eventRsvp.ts); doc [features/event-rsvp.md](features/event-rsvp.md)
- **Frontend:** [pages/events/Events.tsx](../frontend/src/pages/events/Events.tsx), [pages/events/EventMonthCalendar.tsx](../frontend/src/pages/events/EventMonthCalendar.tsx), [api/event.api.ts](../frontend/src/api/event.api.ts)
- **DB models:** `Event` (`rsvpEnabled`, `rsvpDeadline`, `capacity`), `EventRsvp`, `EventVolunteerSlot`, `EventVolunteerSignup`
- **Permission key:** `events`
- **Tests:** [session-year-events.test.ts](../backend/tests/session-year-events.test.ts), [event-rsvp.test.ts](../backend/tests/event-rsvp.test.ts)
- **Note:** Files are named event.* (singular), not events.*.

### Website builder: site settings, pages, page editor, media, blog posts, forms, navigation, design

- **App URL:** /website-builder (?tab=...) and /website-builder/pages/:id
- **API:** `/api/v1/sites`
- **Backend:** [backend/src/modules/sites/](../backend/src/modules/sites): [sites.routes.ts](../backend/src/modules/sites/sites.routes.ts), [sites.service.ts](../backend/src/modules/sites/sites.service.ts), [sites.controller.ts](../backend/src/modules/sites/sites.controller.ts), [sites.repository.ts](../backend/src/modules/sites/sites.repository.ts), [sites.logic.ts](../backend/src/modules/sites/sites.logic.ts), [sites.preview.ts](../backend/src/modules/sites/sites.preview.ts), [sites.scheduler.ts](../backend/src/modules/sites/sites.scheduler.ts)
- **Frontend:** [pages/website/WebsiteBuilder.tsx](../frontend/src/pages/website/WebsiteBuilder.tsx), [pages/website/tabs](../frontend/src/pages/website/tabs), [pages/website/editor/PageEditor.tsx](../frontend/src/pages/website/editor/PageEditor.tsx), [pages/website/editor/PuckEditor.tsx](../frontend/src/pages/website/editor/PuckEditor.tsx), [pages/website/media](../frontend/src/pages/website/media), [pages/website/sites.queries.ts](../frontend/src/pages/website/sites.queries.ts), [site/blocks](../frontend/src/site/blocks), [site/editor](../frontend/src/site/editor)
- **DB models:** `Site`, `SitePage`, `SitePageVersion`, `SiteMedia`, `SitePost`, `SiteForm`, `SiteFormSubmission`
- **Permission key:** `website`
- **Tests:** [sites-logic.test.ts](../backend/tests/sites-logic.test.ts), [site-logic.test.ts](../frontend/src/site/__tests__/site-logic.test.ts)
- **Feature doc:** [docs/website-builder/GUIDE.md](website-builder/GUIDE.md)
- **Note:** sites.routes.ts is one large file (~159 routes) with admin and public routers, organised by comment headers. Old /web/* URLs redirect to tabs.

### Website custom domains

- **App URL:** /website-builder?tab=domains
- **API:** `/api/v1/sites (Domains section)`
- **Backend:** [backend/src/modules/sites/](../backend/src/modules/sites): [sites.domains.service.ts](../backend/src/modules/sites/sites.domains.service.ts), [decide.ts](../backend/src/modules/sites/domains/decide.ts), [dns.ts](../backend/src/modules/sites/domains/dns.ts), [hostname.ts](../backend/src/modules/sites/domains/hostname.ts), [provider.ts](../backend/src/modules/sites/domains/provider.ts)
- **Frontend:** [pages/website/tabs/DomainsTab.tsx](../frontend/src/pages/website/tabs/DomainsTab.tsx), [site/host.ts](../frontend/src/site/host.ts)
- **DB models:** `SiteDomain`
- **Permission key:** `website`
- **Note:** Hosting is cPanel shared hosting, so check DNS/SSL provider assumptions before changing.

### School profile website content (committee, albums, downloads, admission circulars, staff visibility, compliance checklist)

- **App URL:** /website-builder?tab=profile / ?tab=content
- **API:** `/api/v1/sites (Website v3 section)`
- **Backend:** [backend/src/modules/sites/](../backend/src/modules/sites): [sites.content.service.ts](../backend/src/modules/sites/sites.content.service.ts), [sites.data.service.ts](../backend/src/modules/sites/sites.data.service.ts), [sites.portal.service.ts](../backend/src/modules/sites/sites.portal.service.ts), [sites.portal.logic.ts](../backend/src/modules/sites/sites.portal.logic.ts)
- **Frontend:** [pages/website/tabs/ProfileTab.tsx](../frontend/src/pages/website/tabs/ProfileTab.tsx), [pages/website/tabs/ContentTab.tsx](../frontend/src/pages/website/tabs/ContentTab.tsx), [pages/website/tabs/ComplianceChecklist.tsx](../frontend/src/pages/website/tabs/ComplianceChecklist.tsx), [pages/website/content](../frontend/src/pages/website/content), [pages/website/profile](../frontend/src/pages/website/profile)
- **DB models:** `SiteCommitteeMember`, `SiteAlbum`, `SiteAlbumPhoto`, `SiteDownload`, `SiteAdmissionCircular`
- **Permission key:** `website`
- **Tests:** [sites-portal-data.test.ts](../backend/tests/sites-portal-data.test.ts), [institution-profile.test.ts](../backend/tests/institution-profile.test.ts)
- **Feature doc:** [docs/redesign/WEBSITE_V3_PLAN.md](redesign/WEBSITE_V3_PLAN.md)
- **Note:** Public pages also read live school data (results, routine, fees, holidays) from other modules through the sites public router.

### Website collections and custom code modules

- **App URL:** /website-builder?tab=modules
- **API:** `/api/v1/sites (custom modules + collections sections)`
- **Backend:** [backend/src/modules/sites/](../backend/src/modules/sites): [sites.collections.ts](../backend/src/modules/sites/sites.collections.ts), [sites.collections.service.ts](../backend/src/modules/sites/sites.collections.service.ts), [sites.collections.logic.ts](../backend/src/modules/sites/sites.collections.logic.ts), [sites.collections.templates.ts](../backend/src/modules/sites/sites.collections.templates.ts), [sites.modules.service.ts](../backend/src/modules/sites/sites.modules.service.ts), [sites.modules.logic.ts](../backend/src/modules/sites/sites.modules.logic.ts), [sites.modules.controller.ts](../backend/src/modules/sites/sites.modules.controller.ts)
- **Frontend:** [pages/website/tabs/ModulesTab.tsx](../frontend/src/pages/website/tabs/ModulesTab.tsx), [pages/website/modules](../frontend/src/pages/website/modules), [pages/website/tabs/CodeTab.tsx](../frontend/src/pages/website/tabs/CodeTab.tsx), [site/modules](../frontend/src/site/modules), [site/collections.ts](../frontend/src/site/collections.ts), [site/code](../frontend/src/site/code)
- **DB models:** `SiteModule`, `SiteModuleVersion`
- **Permission key:** `website`
- **Tests:** [sites-collections-logic.test.ts](../backend/tests/sites-collections-logic.test.ts), [sites-collections.test.ts](../backend/tests/sites-collections.test.ts), [sites-modules.test.ts](../backend/tests/sites-modules.test.ts), [modules-logic.test.ts](../frontend/src/site/__tests__/modules-logic.test.ts)
- **Feature doc:** [docs/plans/FEATURES_V4_PLAN.md](plans/FEATURES_V4_PLAN.md)
- **Note:** Collections query API is whitelisted in the service registry (unknown field = 400); module editing allowed for ADMIN or users in site.settings.websiteDeveloperUserIds.

### Website shop and online courses (commerce + LMS, customer accounts)

- **App URL:** /website-builder?tab=shop / ?tab=courses; public /s/:subdomain/shop etc.
- **API:** `/api/v1/sites (admin) and /api/v1/public/sites (catalogue, orders, gateway callbacks)`
- **Backend:** [backend/src/modules/sites/](../backend/src/modules/sites): [sites.commerce.service.ts](../backend/src/modules/sites/sites.commerce.service.ts), [sites.commerce.logic.ts](../backend/src/modules/sites/sites.commerce.logic.ts), [sites.commerce.controller.ts](../backend/src/modules/sites/sites.commerce.controller.ts), [sites.lms.service.ts](../backend/src/modules/sites/sites.lms.service.ts), [sites.lms.controller.ts](../backend/src/modules/sites/sites.lms.controller.ts), [sites.customer.auth.ts](../backend/src/modules/sites/sites.customer.auth.ts)
- **Frontend:** [pages/website/tabs/ShopTab.tsx](../frontend/src/pages/website/tabs/ShopTab.tsx), [pages/website/tabs/CoursesTab.tsx](../frontend/src/pages/website/tabs/CoursesTab.tsx), [pages/website/tabs/shop](../frontend/src/pages/website/tabs/shop), [pages/website/tabs/courses](../frontend/src/pages/website/tabs/courses), [site/public/Shop.tsx](../frontend/src/site/public/Shop.tsx), [site/public/Cart.tsx](../frontend/src/site/public/Cart.tsx), [site/public/Checkout.tsx](../frontend/src/site/public/Checkout.tsx), [site/public/Courses.tsx](../frontend/src/site/public/Courses.tsx), [site/public/Learn.tsx](../frontend/src/site/public/Learn.tsx), [site/public/Account.tsx](../frontend/src/site/public/Account.tsx)
- **DB models:** `SiteProduct`, `SiteCourse`, `SiteCourseLesson`, `SiteCustomer`, `SiteOrder`, `SiteEnrollment`, `SiteLessonProgress`
- **Permission key:** `website`
- **Tests:** [sites-commerce-logic.test.ts](../backend/tests/sites-commerce-logic.test.ts), [site-customer-reset-token.test.ts](../backend/tests/site-customer-reset-token.test.ts)
- **Feature doc:** [docs/redesign/WEBSITE_V2_BRIEF.md](redesign/WEBSITE_V2_BRIEF.md)
- **Note:** Payment gateway callbacks are not nested under /:siteId; site customers are separate from app users (own auth).

### Public website renderer (what visitors see)

- **App URL:** /s/:subdomain/* (or custom domain)
- **API:** `/api/v1/public/sites`
- **Backend:** [backend/src/modules/sites/](../backend/src/modules/sites): [sites.public.service.ts](../backend/src/modules/sites/sites.public.service.ts), [sites.portal.public.service.ts](../backend/src/modules/sites/sites.portal.public.service.ts), [sites.routes.ts](../backend/src/modules/sites/sites.routes.ts)
- **Frontend:** [site/PublicSite.tsx](../frontend/src/site/PublicSite.tsx), [site/SiteRoot.tsx](../frontend/src/site/SiteRoot.tsx), [site/render.tsx](../frontend/src/site/render.tsx), [site/runtime.tsx](../frontend/src/site/runtime.tsx), [site/api.ts](../frontend/src/site/api.ts), [site/public](../frontend/src/site/public), [site/templates](../frontend/src/site/templates), [site/theme.ts](../frontend/src/site/theme.ts)
- **DB models:** `Site`, `SitePage`, `SitePost`
- **Tests:** [site-logic.test.ts](../frontend/src/site/__tests__/site-logic.test.ts), [sites-portal-data.test.ts](../backend/tests/sites-portal-data.test.ts)
- **Feature doc:** [docs/redesign/WEBSITE_V3_PLAN.md](redesign/WEBSITE_V3_PLAN.md)
- **Note:** No auth, any origin (CORS exemption in app.ts); rate limits are defined inside sites.routes.ts. Donation pages 404 when the donations module is off.

### AI website generation and ZIP site import

- **App URL:** /website-builder
- **API:** `/api/v1/sites/me/generate`
- **Backend:** [backend/src/modules/sites/](../backend/src/modules/sites): [sites.ai.ts](../backend/src/modules/sites/sites.ai.ts), [sites.controller.ts](../backend/src/modules/sites/sites.controller.ts)
- **Frontend:** [pages/website/GenerateAiModal.tsx](../frontend/src/pages/website/GenerateAiModal.tsx), [pages/website/import/ImportWizard.tsx](../frontend/src/pages/website/import/ImportWizard.tsx), [pages/website/import/logic.ts](../frontend/src/pages/website/import/logic.ts)
- **DB models:** `SitePage`
- **Permission key:** `website`
- **Tests:** [zip-import.test.ts](../frontend/src/pages/website/import/__tests__/zip-import.test.ts)
- **Note:** Generate creates draft pages only; ZIP import runs in the browser and uploads assets.

### Support tickets (school to platform helpdesk)

- **App URL:** /support and /super-admin/support
- **API:** `/api/v1/support`
- **Backend:** [backend/src/modules/support/](../backend/src/modules/support): [support.routes.ts](../backend/src/modules/support/support.routes.ts), [support.service.ts](../backend/src/modules/support/support.service.ts), [support.logic.ts](../backend/src/modules/support/support.logic.ts), [support.controller.ts](../backend/src/modules/support/support.controller.ts)
- **Frontend:** [pages/support/SupportTickets.tsx](../frontend/src/pages/support/SupportTickets.tsx), [pages/support/TicketThread.tsx](../frontend/src/pages/support/TicketThread.tsx), [pages/support/NewTicketModal.tsx](../frontend/src/pages/support/NewTicketModal.tsx), [pages/support/PlatformSupportConsole.tsx](../frontend/src/pages/support/PlatformSupportConsole.tsx), [pages/support/support.api.ts](../frontend/src/pages/support/support.api.ts)
- **DB models:** `SupportTicket`, `SupportTicketMessage`
- **Note:** Has two routers in one file (platform agents and tenant users). Not the same as Support Access sessions (/super-admin/support-access), which live elsewhere.

### Developer API keys and read-only public API

- **App URL:** /developer
- **API:** `/api/v1/api-keys and /api/v1/public-api`
- **Backend:** [backend/src/modules/api-keys/](../backend/src/modules/api-keys): [apiKeys.routes.ts](../backend/src/modules/api-keys/apiKeys.routes.ts), [apiKeys.service.ts](../backend/src/modules/api-keys/apiKeys.service.ts), [apiKeys.logic.ts](../backend/src/modules/api-keys/apiKeys.logic.ts), [apiKeyAuth.middleware.ts](../backend/src/modules/api-keys/apiKeyAuth.middleware.ts), [publicApi.service.ts](../backend/src/modules/api-keys/publicApi.service.ts)
- **Frontend:** [pages/developer/DeveloperSettings.tsx](../frontend/src/pages/developer/DeveloperSettings.tsx), [pages/developer/ApiKeysTab.tsx](../frontend/src/pages/developer/ApiKeysTab.tsx), [pages/developer/SecretRevealModal.tsx](../frontend/src/pages/developer/SecretRevealModal.tsx), [pages/developer/developer.api.ts](../frontend/src/pages/developer/developer.api.ts)
- **DB models:** `ApiKey`
- **Note:** Public API exposes students and invoices only; no tests cover it.

### Outgoing webhooks (event notifications to other systems)

- **App URL:** /developer (Webhooks tab)
- **API:** `/api/v1/webhooks`
- **Backend:** [backend/src/modules/webhooks/](../backend/src/modules/webhooks): [webhooks.routes.ts](../backend/src/modules/webhooks/webhooks.routes.ts), [webhooks.service.ts](../backend/src/modules/webhooks/webhooks.service.ts), [webhooks.dispatcher.ts](../backend/src/modules/webhooks/webhooks.dispatcher.ts), [webhooks.hooks.ts](../backend/src/modules/webhooks/webhooks.hooks.ts), [webhooks.logic.ts](../backend/src/modules/webhooks/webhooks.logic.ts)
- **Frontend:** [pages/developer/WebhooksTab.tsx](../frontend/src/pages/developer/WebhooksTab.tsx), [pages/developer/WebhookFormModal.tsx](../frontend/src/pages/developer/WebhookFormModal.tsx), [pages/developer/WebhookDeliveriesDrawer.tsx](../frontend/src/pages/developer/WebhookDeliveriesDrawer.tsx)
- **DB models:** `WebhookEndpoint`, `WebhookDelivery`
- **Note:** webhooks.hooks.ts is where other modules fire events; Brevo's incoming webhook is in the email module, not here.

### Help center and What's new changelog

- **App URL:** /help and /help/whats-new
- **Frontend:** [pages/help/HelpCenter.tsx](../frontend/src/pages/help/HelpCenter.tsx), [pages/help/WhatsNew.tsx](../frontend/src/pages/help/WhatsNew.tsx), [pages/help/helpArticles.ts](../frontend/src/pages/help/helpArticles.ts), [pages/help/changelog.data.ts](../frontend/src/pages/help/changelog.data.ts), [pages/help/SimpleMarkdown.tsx](../frontend/src/pages/help/SimpleMarkdown.tsx)
- **Note:** Frontend only. Edit helpArticles.ts / changelog.data.ts to change the text; nothing in the database.

### Public sign-up pages (school application, student registration)

- **App URL:** /apply and /apply-admission
- **API:** `/api/v1/institution-applications, /api/v1/student-applications`
- **Backend:** [backend/src/modules/institution-application/](../backend/src/modules/institution-application)
- **Frontend:** [pages/public/ApplyInstitution.tsx](../frontend/src/pages/public/ApplyInstitution.tsx), [pages/public/StudentRegistration.tsx](../frontend/src/pages/public/StudentRegistration.tsx), [pages/public/LanguageToggle.tsx](../frontend/src/pages/public/LanguageToggle.tsx)
- **Tests:** [student-applications.test.ts](../backend/tests/student-applications.test.ts)
- **Note:** The pages sit in this area but their backends belong to other modules (institution-application, students).

### Shared school mailbox

- **Backend:** [modules.registry.ts](../backend/src/modules/institution/modules.registry.ts)
- **Module switch:** `mailbox`
- **Note:** Not built yet: only the Settings > Modules switch exists; there is no backend module or page.

## Operations

### Library: books, issue/return, fines, overdue

- **App URL:** /library
- **API:** `/api/v1/library`
- **Backend:** [backend/src/modules/library/](../backend/src/modules/library): [library.routes.ts](../backend/src/modules/library/library.routes.ts), [library.service.ts](../backend/src/modules/library/library.service.ts), [library.logic.ts](../backend/src/modules/library/library.logic.ts), [library.scheduler.ts](../backend/src/modules/library/library.scheduler.ts)
- **Frontend:** [pages/library/LibraryManagement.tsx](../frontend/src/pages/library/LibraryManagement.tsx), [pages/library/LibraryReports.tsx](../frontend/src/pages/library/LibraryReports.tsx), [pages/library/FineRuleModal.tsx](../frontend/src/pages/library/FineRuleModal.tsx)
- **DB models:** `LibraryBook`, `LibraryIssue`, `LibraryFineRule`
- **Tests:** [inventory-library-transport-logic.test.ts](../backend/tests/inventory-library-transport-logic.test.ts), [library-myissues-edge.test.ts](../backend/tests/library-myissues-edge.test.ts)
- **Note:** Role-gated via requireRole (ADMIN/LIBRARIAN), not T6 rights; daily overdue job started from server.ts startSchedulers().

### Library: student/guardian 'my issued books' view

- **App URL:** /library
- **API:** `/api/v1/library`
- **Backend:** [backend/src/modules/library/](../backend/src/modules/library): [library.routes.ts](../backend/src/modules/library/library.routes.ts), [library.service.ts](../backend/src/modules/library/library.service.ts)
- **Frontend:** [pages/library/MyLibraryIssues.tsx](../frontend/src/pages/library/MyLibraryIssues.tsx)
- **DB models:** `LibraryIssue`
- **Tests:** [library-myissues-edge.test.ts](../backend/tests/library-myissues-edge.test.ts)
- **Note:** Same /library URL; App.tsx swaps to MyLibraryIssues for STUDENT/GUARDIAN roles.

### Inventory & assets: assets, allocation, maintenance, stock, purchases

- **App URL:** /inventory
- **API:** `/api/v1/inventory`
- **Backend:** [backend/src/modules/inventory/](../backend/src/modules/inventory): [inventory.routes.ts](../backend/src/modules/inventory/inventory.routes.ts), [inventory.service.ts](../backend/src/modules/inventory/inventory.service.ts), [inventory.logic.ts](../backend/src/modules/inventory/inventory.logic.ts)
- **Frontend:** [pages/inventory/InventoryHub.tsx](../frontend/src/pages/inventory/InventoryHub.tsx), [pages/inventory/AssetsTab.tsx](../frontend/src/pages/inventory/AssetsTab.tsx), [pages/inventory/StockTab.tsx](../frontend/src/pages/inventory/StockTab.tsx), [pages/inventory/PurchasesTab.tsx](../frontend/src/pages/inventory/PurchasesTab.tsx), [pages/inventory/MaintenanceTab.tsx](../frontend/src/pages/inventory/MaintenanceTab.tsx), [pages/inventory/InventoryReportsTab.tsx](../frontend/src/pages/inventory/InventoryReportsTab.tsx), [pages/inventory/inventory.api.ts](../frontend/src/pages/inventory/inventory.api.ts)
- **DB models:** `AssetCategory`, `Asset`, `AssetAllocation`, `AssetMaintenance`, `StockItem`, `StockMovement`, `PurchaseRecord`
- **Tests:** [inventory-library-transport-logic.test.ts](../backend/tests/inventory-library-transport-logic.test.ts)
- **Note:** requireRole gated (SUPER_ADMIN/ADMIN/ACCOUNTANT); purchases are not posted to the T8 ledger automatically.

### Transport: vehicles, routes, stops, student assignments, transport fees

- **App URL:** /transport
- **API:** `/api/v1/transport`
- **Backend:** [backend/src/modules/transport/](../backend/src/modules/transport): [transport.routes.ts](../backend/src/modules/transport/transport.routes.ts), [transport.service.ts](../backend/src/modules/transport/transport.service.ts), [transport.logic.ts](../backend/src/modules/transport/transport.logic.ts), [transport.dto.ts](../backend/src/modules/transport/transport.dto.ts)
- **Frontend:** [pages/transport/TransportManagement.tsx](../frontend/src/pages/transport/TransportManagement.tsx), [pages/transport/TransportFees.tsx](../frontend/src/pages/transport/TransportFees.tsx), [pages/transport/RouteReport.tsx](../frontend/src/pages/transport/RouteReport.tsx), [pages/transport/transport.queries.ts](../frontend/src/pages/transport/transport.queries.ts)
- **DB models:** `TransportVehicle`, `TransportRoute`, `TransportStop`, `TransportAssignment`
- **Tests:** [transport.dto.test.ts](../backend/tests/transport.dto.test.ts), [inventory-library-transport-logic.test.ts](../backend/tests/inventory-library-transport-logic.test.ts)
- **Note:** requireRole gated (ADMIN/TRANSPORT_OFFICER); students/guardians get MyTransportAssignment.tsx on the same /transport URL.

### Reports page (classic reports)

- **App URL:** /reports
- **API:** `/api/v1/reports`
- **Backend:** [backend/src/modules/reports/](../backend/src/modules/reports): [reports.routes.ts](../backend/src/modules/reports/reports.routes.ts), [reports.controller.ts](../backend/src/modules/reports/reports.controller.ts), [reports.service.ts](../backend/src/modules/reports/reports.service.ts), [reports.repository.ts](../backend/src/modules/reports/reports.repository.ts)
- **Frontend:** [pages/reports/Reports.tsx](../frontend/src/pages/reports/Reports.tsx)
- **Permission key:** `reports`
- **Tests:** [reports-attendance-rate.test.ts](../backend/tests/reports-attendance-rate.test.ts)
- **Note:** Uses rights('reports', view/export) from T6; fee reports live separately under /fees/reports (fee-dues module).

### Analytics dashboards (finance, academic, attendance, admissions) + saved views

- **App URL:** /analytics
- **API:** `/api/v1/reports/analytics`
- **Backend:** [backend/src/modules/reports/](../backend/src/modules/reports): [analytics.service.ts](../backend/src/modules/reports/analytics.service.ts), [analytics.logic.ts](../backend/src/modules/reports/analytics.logic.ts), [analytics.access.ts](../backend/src/modules/reports/analytics.access.ts), [analytics.scope.ts](../backend/src/modules/reports/analytics.scope.ts), [savedViews.service.ts](../backend/src/modules/reports/savedViews.service.ts)
- **Frontend:** [pages/analytics/AnalyticsHub.tsx](../frontend/src/pages/analytics/AnalyticsHub.tsx), [pages/analytics/FinanceTab.tsx](../frontend/src/pages/analytics/FinanceTab.tsx), [pages/analytics/AcademicTab.tsx](../frontend/src/pages/analytics/AcademicTab.tsx), [pages/analytics/AttendanceTab.tsx](../frontend/src/pages/analytics/AttendanceTab.tsx), [pages/analytics/AdmissionsTab.tsx](../frontend/src/pages/analytics/AdmissionsTab.tsx), [pages/analytics/analytics.queries.ts](../frontend/src/pages/analytics/analytics.queries.ts)
- **DB models:** `SavedReportView`
- **Permission key:** `reports`
- **Tests:** [reports-analytics-logic.test.ts](../backend/tests/reports-analytics-logic.test.ts)
- **Note:** Lives inside the reports module (no separate analytics backend dir); access rules duplicated in frontend analytics.access.ts.

### Scheduled reports (email reports on a schedule)

- **App URL:** /analytics/schedules
- **API:** `/api/v1/reports/schedules`
- **Backend:** [backend/src/modules/reports/](../backend/src/modules/reports): [schedules.service.ts](../backend/src/modules/reports/schedules.service.ts), [reportSchedule.runner.ts](../backend/src/modules/reports/reportSchedule.runner.ts), [reportSchedule.scheduler.ts](../backend/src/modules/reports/reportSchedule.scheduler.ts)
- **Frontend:** [pages/analytics/ScheduledReports.tsx](../frontend/src/pages/analytics/ScheduledReports.tsx), [pages/analytics/ScheduleFormModal.tsx](../frontend/src/pages/analytics/ScheduleFormModal.tsx), [pages/analytics/cronBuilder.ts](../frontend/src/pages/analytics/cronBuilder.ts)
- **DB models:** `ReportSchedule`
- **Permission key:** `reports`
- **Note:** Runs every 5 min via startReportScheduleJob in server.ts; log-only when email is not configured.

### Report builder (custom reports: source, columns, filters, group-by, export, schedule)

- **App URL:** /reports/builder
- **API:** `/api/v1/reports/builder` (sources, preview, export, saved reports, recipients); mounted inside [reports.routes.ts](../backend/src/modules/reports/reports.routes.ts) before its `reports` gate
- **Backend:** [backend/src/modules/reports/builder/](../backend/src/modules/reports/builder) (whitelisted sources and fields, query, CSV/Excel with formula-injection guard); saved as `SavedReportView` (`reportKey = custom:<source>`), schedules as `ReportSchedule`
- **Frontend:** [pages/reports/builder/](../frontend/src/pages/reports/builder) (incl. `ScheduleReportModal.tsx`, `reportBuilder.api.ts`); Bangla in `i18n/bn.reportBuilder.ts`
- **Module switch:** `report_builder` (on by default); **Permission key:** `reportBuilder` (view / create / export / approve = share + schedule)
- **Tests:** [report-builder-logic.test.ts](../backend/tests/report-builder-logic.test.ts), [report-builder.test.ts](../backend/tests/report-builder.test.ts)
- **Feature doc:** [features/report-builder.md](features/report-builder.md)

### Data export (download all school data)

- **App URL:** /data-export
- **API:** `/api/v1/data-export`
- **Backend:** [backend/src/modules/data-export/](../backend/src/modules/data-export): [dataExport.routes.ts](../backend/src/modules/data-export/dataExport.routes.ts), [dataExport.service.ts](../backend/src/modules/data-export/dataExport.service.ts), [dataExport.runner.ts](../backend/src/modules/data-export/dataExport.runner.ts), [dataExport.scheduler.ts](../backend/src/modules/data-export/dataExport.scheduler.ts)
- **Frontend:** [pages/data-export/DataExport.tsx](../frontend/src/pages/data-export/DataExport.tsx), [pages/data-export/dataExport.api.ts](../frontend/src/pages/data-export/dataExport.api.ts)
- **DB models:** `DataExportJob`
- **Note:** SUPER_ADMIN/ADMIN only; background job builds exports and deletes expired ones; no tests yet.

## App-wide core

### Trash & restore (recycle bin)

- **App URL:** /settings/trash
- **API:** `/api/v1/trash`
- **Backend:** [backend/src/modules/trash/](../backend/src/modules/trash): [trash.routes.ts](../backend/src/modules/trash/trash.routes.ts), [trash.service.ts](../backend/src/modules/trash/trash.service.ts), [trash.registry.ts](../backend/src/modules/trash/trash.registry.ts), [trash.scheduler.ts](../backend/src/modules/trash/trash.scheduler.ts), [softDelete.ts](../backend/src/config/softDelete.ts)
- **Frontend:** [pages/settings/trash/TrashPage.tsx](../frontend/src/pages/settings/trash/TrashPage.tsx), [pages/settings/trash/trash.api.ts](../frontend/src/pages/settings/trash/trash.api.ts), [pages/settings/trash/trash.logic.ts](../frontend/src/pages/settings/trash/trash.logic.ts)
- **DB models:** `TrashEntry`
- **Permission key:** `trash`
- **Tests:** [trash-logic.test.ts](../backend/tests/trash-logic.test.ts), [trash.test.ts](../backend/tests/trash.test.ts)
- **Feature doc:** [docs/features/T5-trash-restore.md](features/T5-trash-restore.md)
- **Note:** New deletable entity types must be added to trash.registry.ts; 30-day auto purge job.

### System info / system update page

- **App URL:** /system-update
- **API:** `/api/v1/system`
- **Backend:** [backend/src/modules/system/](../backend/src/modules/system): [system.routes.ts](../backend/src/modules/system/system.routes.ts)
- **Frontend:** [pages/settings/SystemUpdate.tsx](../frontend/src/pages/settings/SystemUpdate.tsx)
- **Note:** Single route GET /info, SUPER_ADMIN/ADMIN only.

### School Settings page (profile, branding, grading, notifications, locale, plan, branches, fees, print)

- **App URL:** /settings
- **API:** `/api/v1/institution`
- **Backend:** [backend/src/modules/institution/](../backend/src/modules/institution): [institution.routes.ts](../backend/src/modules/institution/institution.routes.ts), [institution.service.ts](../backend/src/modules/institution/institution.service.ts), [institution.settings.ts](../backend/src/modules/institution/institution.settings.ts)
- **Frontend:** [pages/settings/Settings.tsx](../frontend/src/pages/settings/Settings.tsx), [pages/settings/tabs](../frontend/src/pages/settings/tabs), [pages/settings/settings.queries.ts](../frontend/src/pages/settings/settings.queries.ts), [pages/settings/SecuritySettings.tsx](../frontend/src/pages/settings/SecuritySettings.tsx)
- **Permission key:** `settings`
- **Tests:** [institution-profile.test.ts](../backend/tests/institution-profile.test.ts)
- **Note:** Tabs chosen by ?tab= query (TabId union in Settings.tsx); each tab may call a different backend module (fees, print-templates, branches, email).

### Settings -> Modules (turn optional/Islamic features on or off)

- **App URL:** /settings?tab=modules
- **API:** `/api/v1/institution/modules`
- **Backend:** [backend/src/modules/institution/](../backend/src/modules/institution): [modules.registry.ts](../backend/src/modules/institution/modules.registry.ts), [modules.service.ts](../backend/src/modules/institution/modules.service.ts), [modules.controller.ts](../backend/src/modules/institution/modules.controller.ts), [requireModule.middleware.ts](../backend/src/middleware/requireModule.middleware.ts)
- **Frontend:** [pages/settings/tabs/ModulesTab.tsx](../frontend/src/pages/settings/tabs/ModulesTab.tsx), [lib/modules.ts](../frontend/src/lib/modules.ts), [hooks/useModules.ts](../frontend/src/hooks/useModules.ts)
- **Module switch:** `islamic.donations, islamic.character, islamic.hifz, tutor_payouts, appointments, mailbox`
- **Permission key:** `settings`
- **Tests:** [module-switches.test.ts](../backend/tests/module-switches.test.ts), [modules-logic.test.ts](../frontend/src/lib/__tests__/modules-logic.test.ts)
- **Feature doc:** [docs/features/T0-module-switches.md](features/T0-module-switches.md)
- **Note:** Adding a module = edit BOTH backend modules.registry.ts and frontend lib/modules.ts, then gate routes with requireModule('`<key>`').

### Settings -> Permissions (role grids, custom roles, user access)

- **App URL:** /settings?tab=permissions
- **API:** `/api/v1/permissions`
- **Backend:** [backend/src/modules/permissions/](../backend/src/modules/permissions): [permissions.catalog.ts](../backend/src/modules/permissions/permissions.catalog.ts), [permissions.routes.ts](../backend/src/modules/permissions/permissions.routes.ts), [permissions.service.ts](../backend/src/modules/permissions/permissions.service.ts), [permission.middleware.ts](../backend/src/middleware/permission.middleware.ts)
- **Frontend:** [pages/settings/permissions/PermissionsTab.tsx](../frontend/src/pages/settings/permissions/PermissionsTab.tsx), [pages/settings/permissions/UserAccessSection.tsx](../frontend/src/pages/settings/permissions/UserAccessSection.tsx), [lib/permissions.ts](../frontend/src/lib/permissions.ts), [hooks/usePermissions.ts](../frontend/src/hooks/usePermissions.ts)
- **DB models:** `Permission`, `RoleRights`, `CustomRole`, `StaffRole`
- **Permission key:** `settings`
- **Tests:** [permissions.test.ts](../backend/tests/permissions.test.ts), [permissions-logic.test.ts](../backend/tests/permissions-logic.test.ts), [permissions-logic.test.ts](../frontend/src/lib/__tests__/permissions-logic.test.ts)
- **Feature doc:** [docs/features/T6-permissions-branches.md](features/T6-permissions-branches.md)
- **Note:** Catalogue keys live in permissions.catalog.ts; library/inventory/transport/data-export still use requireRole, not rights().

### Design system showcase page

- **App URL:** /design-system
- **Frontend:** [pages/design-system/DesignSystem.tsx](../frontend/src/pages/design-system/DesignSystem.tsx), [components/ui](../frontend/src/components/ui)
- **Note:** Visual catalogue of shared UI components (components/ui/*); frontend only.

### App-wide: backend env/config

- **Backend:** [backend/src/config/](../backend/src/config): [env.ts](../backend/src/config/env.ts), [blockProdDotenv.ts](../backend/src/config/blockProdDotenv.ts), [prisma.ts](../backend/src/config/prisma.ts), [redis.ts](../backend/src/config/redis.ts), [branchScope.ts](../backend/src/config/branchScope.ts)
- **Note:** New env vars must be declared in env.ts; blockProdDotenv stops a prod .env from loading locally; never commit backend/.env.

### App-wide: auth, permission and module middleware

- **Backend:** [backend/src/middleware/](../backend/src/middleware): [auth.middleware.ts](../backend/src/middleware/auth.middleware.ts), [rbac.middleware.ts](../backend/src/middleware/rbac.middleware.ts), [permission.middleware.ts](../backend/src/middleware/permission.middleware.ts), [requireModule.middleware.ts](../backend/src/middleware/requireModule.middleware.ts), [tenant.middleware.ts](../backend/src/middleware/tenant.middleware.ts), [requireTenant.middleware.ts](../backend/src/middleware/requireTenant.middleware.ts), [readonly.middleware.ts](../backend/src/middleware/readonly.middleware.ts), [audit.middleware.ts](../backend/src/middleware/audit.middleware.ts)
- **Module switch:** `requireModule('<key>')`
- **Permission key:** `rights('<catalogKey>', ...)`
- **Tests:** [authorization.test.ts](../backend/tests/authorization.test.ts), [ownership.test.ts](../backend/tests/ownership.test.ts), [users-tenant-isolation.test.ts](../backend/tests/users-tenant-isolation.test.ts), [module-switches.test.ts](../backend/tests/module-switches.test.ts)
- **Note:** Typical route chain: authenticate, setTenant, auditLog, then requireRole or rights(); routers mounted in backend/src/app.ts.

### App-wide: background jobs & queues (schedulers, BullMQ)

- **Backend:** [backend/src/queues/](../backend/src/queues): [server.ts](../backend/src/server.ts), [notificationQueue.ts](../backend/src/queues/notificationQueue.ts), [notificationWorker.ts](../backend/src/queues/notificationWorker.ts), [reminderQueue.ts](../backend/src/queues/reminderQueue.ts), [reminderWorker.ts](../backend/src/queues/reminderWorker.ts), [billingQueue.ts](../backend/src/queues/billingQueue.ts), [billingWorker.ts](../backend/src/queues/billingWorker.ts)
- **Tests:** [reminder-notifications.test.ts](../backend/tests/reminder-notifications.test.ts)
- **Note:** All cron-style jobs are registered in startSchedulers() in server.ts; each job's code sits in its module's *.scheduler.ts.

### App-wide: SMS sending

- **API:** `/api/v1/sms-credits`
- **Backend:** [backend/src/utils/](../backend/src/utils): [sms.service.ts](../backend/src/utils/sms.service.ts), [sms.providers.ts](../backend/src/utils/sms.providers.ts), [phone.ts](../backend/src/utils/phone.ts)
- **DB models:** `SmsCreditPurchase`
- **Tests:** [p0-sms.test.ts](../backend/tests/p0-sms.test.ts), [p5-sms-providers.test.ts](../backend/tests/p5-sms-providers.test.ts), [p5-sms-credits.test.ts](../backend/tests/p5-sms-credits.test.ts)
- **Feature doc:** [docs/features/P5-sms-credits.md](features/P5-sms-credits.md)
- **Note:** Credits/billing live in backend/src/modules/sms-credits; delivery status polled every 15 min.

### App-wide: email sending

- **Backend:** [backend/src/modules/email/](../backend/src/modules/email): [transport.ts](../backend/src/modules/email/transport.ts), [sender.ts](../backend/src/modules/email/sender.ts), [budget.ts](../backend/src/modules/email/budget.ts), [layout.ts](../backend/src/modules/email/layout.ts), [templates](../backend/src/modules/email/templates), [mailer.ts](../backend/src/utils/mailer.ts)
- **Frontend:** [pages/settings/tabs/EmailTemplatesTab.tsx](../frontend/src/pages/settings/tabs/EmailTemplatesTab.tsx)
- **Tests:** [email-transport-mode.test.ts](../backend/tests/email-transport-mode.test.ts), [email-budget.test.ts](../backend/tests/email-budget.test.ts), [email-layout.test.ts](../backend/tests/email-layout.test.ts), [email-template-registry.test.ts](../backend/tests/email-template-registry.test.ts), [email-unsubscribe.test.ts](../backend/tests/email-unsubscribe.test.ts), [email-suppression-webhook.test.ts](../backend/tests/email-suppression-webhook.test.ts)
- **Note:** Brevo daily budget defers emails; deferred retry job in server.ts.

### App-wide: PDF generation & Bangla fonts

- **Backend:** [backend/src/utils/](../backend/src/utils): [pdfFonts.ts](../backend/src/utils/pdfFonts.ts), [pdfHeader.ts](../backend/src/utils/pdfHeader.ts), [HindSiliguri-Regular.ttf](../backend/assets/fonts/HindSiliguri-Regular.ttf), [HindSiliguri-Bold.ttf](../backend/assets/fonts/HindSiliguri-Bold.ttf), [reportCard.pdf.ts](../backend/src/modules/results/reportCard.pdf.ts), [printDocument.pdf.ts](../backend/src/modules/print-templates/printDocument.pdf.ts)
- **Tests:** [report-card-pdf.test.ts](../backend/tests/report-card-pdf.test.ts), [timetable-pdf-and-fixes.test.ts](../backend/tests/timetable-pdf-and-fixes.test.ts), [p3-print-logic.test.ts](../backend/tests/p3-print-logic.test.ts)
- **Note:** Other PDFs: idcards/idcard.pdf.ts, timetables/timetable.pdf.ts, platformBilling/platformBilling.pdf.ts, fee-dues/export.ts.

### App-wide: database schema & migrations

- **Backend:** [backend/prisma/](../backend/prisma): [schema.prisma](../backend/prisma/schema.prisma), [migrations](../backend/prisma/migrations), [seed.ts](../backend/prisma/seed.ts)
- **Note:** ~68 migrations, newest 20261128130000_t9_appointments; every schema change needs a new migration folder.

### App-wide: frontend router (all page URLs)

- **Frontend:** [App.tsx](../frontend/src/App.tsx), [main.tsx](../frontend/src/main.tsx)
- **Note:** Pages lazy-loaded via lazyWithRetry and declared as `<Route path=...>` in App.tsx; role-based page swaps also happen here.

### App-wide: sidebar / navigation

- **Frontend:** [components/Layout/Sidebar.tsx](../frontend/src/components/Layout/Sidebar.tsx), [components/Layout/Header.tsx](../frontend/src/components/Layout/Header.tsx), [components/Layout/CommandPalette.tsx](../frontend/src/components/Layout/CommandPalette.tsx), phone bottom bar [components/Layout/MobileBottomNav.tsx](../frontend/src/components/Layout/MobileBottomNav.tsx) + [mobileNav.logic.ts](../frontend/src/components/Layout/mobileNav.logic.ts) (test [mobile-nav-logic.test.ts](../frontend/src/components/Layout/__tests__/mobile-nav-logic.test.ts))
- **Note:** Menu items carry roles[] and optional module key; a new page needs a Sidebar entry plus an App.tsx route. The phone bottom bar picks its tabs from getNavTargets(), so it hides whatever the sidebar hides; role tab lists are ROLE_TABS in mobileNav.logic.ts.

### App-wide: Bangla/English text

- **Frontend:** [i18n/index.ts](../frontend/src/i18n/index.ts), [i18n/bn.ts](../frontend/src/i18n/bn.ts), [i18n/bn.appointments.ts](../frontend/src/i18n/bn.appointments.ts), [i18n/bn.missing.ts](../frontend/src/i18n/bn.missing.ts) (Track L fill-in); coverage check [scripts/i18n-missing.cjs](../frontend/scripts/i18n-missing.cjs)
- **Note:** Bangla strings in bn*.ts; permission and module labels keep their own labelBn in catalog/registry files.

### App-wide: API client & React Query hooks

- **Frontend:** [api/client.ts](../frontend/src/api/client.ts), [api](../frontend/src/api), [hooks](../frontend/src/hooks), [main.tsx](../frontend/src/main.tsx)
- **Note:** QueryClient set up in main.tsx; newer features keep *.queries.ts / *.api.ts next to the page instead of in src/api.

### App-wide: theme, colours & design tokens

- **Frontend:** [styles/theme.css](../frontend/src/styles/theme.css), [styles/index.css](../frontend/src/styles/index.css), [lib/chartTheme.ts](../frontend/src/lib/chartTheme.ts), [components/ui](../frontend/src/components/ui)
- **Note:** Colour tokens in theme.css; chart colours in chartTheme.ts; shared components in components/ui.

### App-wide: backend test setup

- **Backend:** [backend/tests/](../backend/tests): [jest.config.js](../backend/jest.config.js), [env.ts](../backend/tests/setup/env.ts), [fixtures.ts](../backend/tests/helpers/fixtures.ts), [p2-fees-fixtures.ts](../backend/tests/helpers/p2-fees-fixtures.ts)
- **Note:** Run with npm test in backend (jest --runInBand); test files are tests/**/*.test.ts; DB tests need the local Docker DB.

### App-wide: local dev scripts

- **Backend:** [scripts/](../scripts): [dev-local.cmd](../scripts/dev-local.cmd), [package.json](../package.json)
- **Note:** dev-local.cmd runs the backend against the local Docker DB (SKIP_DOTENV=true); scripts/dev-local.secrets.cmd holds secrets, do not share it; root npm run dev starts both apps.

### Track F additions (UAT bug fixes, 2026-12-10)

- **Exam routine for students and guardians:** `GET /exams/timetable/mine` in [exams.routes.ts](../backend/src/modules/exams/exams.routes.ts); page [MyExamRoutine.tsx](../frontend/src/pages/exams/MyExamRoutine.tsx)
- **Admin resets a user's password or two-step verification:** [user.security.service.ts](../backend/src/modules/users/user.security.service.ts), routes in [user.routes.ts](../backend/src/modules/users/user.routes.ts), buttons on [Users.tsx](../frontend/src/pages/users/Users.tsx)
- **Full-name search helper:** [nameSearch.ts](../backend/src/utils/nameSearch.ts) (students, guardians)
- **Plain home for custom roles without reports:** [StaffHomeDashboard.tsx](../frontend/src/pages/dashboards/StaffHomeDashboard.tsx)
- **Bangla:** [bn.uatfix.ts](../frontend/src/i18n/bn.uatfix.ts). **Tests:** [uat-track-f.test.ts](../backend/tests/uat-track-f.test.ts)

## Common changes

| I want to... | Open these files | Tip |
|---|---|---|
| Change a label or Bangla text | [i18n/bn.ts](../frontend/src/i18n/bn.ts)<br>[i18n/bn.appointments.ts](../frontend/src/i18n/bn.appointments.ts)<br>[i18n/index.ts](../frontend/src/i18n/index.ts) | English text is usually written inline in the page file; Bangla lives in `bn*.ts`. Permission and module labels keep their own `labelBn` in the catalog/registry files. |
| Add a sidebar menu item | [components/Layout/Sidebar.tsx](../frontend/src/components/Layout/Sidebar.tsx)<br>[App.tsx](../frontend/src/App.tsx) | Give the item `roles[]` (and a module key if optional). A new page also needs a `<Route>` in App.tsx. |
| Add a new page / URL | [App.tsx](../frontend/src/App.tsx)<br>[components/Layout/Sidebar.tsx](../frontend/src/components/Layout/Sidebar.tsx)<br>[components/Layout/CommandPalette.tsx](../frontend/src/components/Layout/CommandPalette.tsx) | Lazy-load the page with `lazyWithRetry`; pass `module=` on the route if it sits behind a module switch. |
| Add a DB column or table | [backend/prisma/schema.prisma](../backend/prisma/schema.prisma)<br>[backend/prisma/migrations](../backend/prisma/migrations) | One new migration folder per change. If you touch `Invoice`, also check the raw SQL in `fee-dues/dues.sql.ts`. |
| Add a Settings > Modules switch | [modules/institution/modules.registry.ts](../backend/src/modules/institution/modules.registry.ts)<br>[lib/modules.ts](../frontend/src/lib/modules.ts)<br>[middleware/requireModule.middleware.ts](../backend/src/middleware/requireModule.middleware.ts)<br>[pages/settings/tabs/ModulesTab.tsx](../frontend/src/pages/settings/tabs/ModulesTab.tsx) | Edit both registry files, then add `requireModule('<key>')` to the routes and `module=` on the route in App.tsx. |
| Add a new Settings tab | [pages/settings/Settings.tsx](../frontend/src/pages/settings/Settings.tsx)<br>[pages/settings/tabs](../frontend/src/pages/settings/tabs) | Add the id to the `TabId` union at the top of Settings.tsx; admins and other roles see different tab sets. |
| Add a permission key (who can see/do what) | [modules/permissions/permissions.catalog.ts](../backend/src/modules/permissions/permissions.catalog.ts)<br>[lib/permissions.ts](../frontend/src/lib/permissions.ts)<br>[middleware/permission.middleware.ts](../backend/src/middleware/permission.middleware.ts) | Edit both catalog files in the same order, then guard routes with `rights('<key>', ...)`. |
| Change an SMS / notification message | [modules/notifications/templates.defaults.ts](../backend/src/modules/notifications/templates.defaults.ts)<br>[pages/settings/tabs/EmailTemplatesTab.tsx](../frontend/src/pages/settings/tabs/EmailTemplatesTab.tsx)<br>[modules/notifications/renderer.ts](../backend/src/modules/notifications/renderer.ts) | Defaults are in templates.defaults.ts; each school can override them in Settings. A new notification type needs a default or the completeness test fails. |
| Add or change a transactional email | [modules/email/templates/registry.ts](../backend/src/modules/email/templates/registry.ts)<br>[modules/email/templates](../backend/src/modules/email/templates)<br>[modules/email/layout.ts](../backend/src/modules/email/layout.ts) | New email types go in `templates/*.templates.ts` and must be registered in registry.ts. |
| Change the invoice / receipt print design | [modules/print-templates/printTemplate.settings.ts](../backend/src/modules/print-templates/printTemplate.settings.ts)<br>[modules/print-templates/printDocument.pdf.ts](../backend/src/modules/print-templates/printDocument.pdf.ts)<br>[pages/settings/print/printDesign.logic.ts](../frontend/src/pages/settings/print/printDesign.logic.ts)<br>[pages/settings/print/DocPreview.tsx](../frontend/src/pages/settings/print/DocPreview.tsx) | printDesign.logic.ts mirrors printTemplate.settings.ts, so change both together. |
| Change the invoice PeopleNIT sends to schools | [modules/platformBilling/platformBilling.pdf.ts](../backend/src/modules/platformBilling/platformBilling.pdf.ts)<br>[pages/billing/platform/InvoicePrintView.tsx](../frontend/src/pages/billing/platform/InvoicePrintView.tsx)<br>[modules/platformBilling/platformBilling.templates.ts](../backend/src/modules/platformBilling/platformBilling.templates.ts) | Issuer address/phone/email is still waiting on an owner decision (see STATUS.md). |
| Change subscription plans or prices | [pages/superadmin/billing/PlansTab.tsx](../frontend/src/pages/superadmin/billing/PlansTab.tsx)<br>[pages/superadmin/billing/PlanModals.tsx](../frontend/src/pages/superadmin/billing/PlanModals.tsx)<br>[modules/billing/billing.service.ts](../backend/src/modules/billing/billing.service.ts)<br>[backend/prisma/seed.ts](../backend/prisma/seed.ts) | Prices are rows in `Plan` / `PlanPrice`: change them in the app at /super-admin/billing, not in code. Plan features: `backend/src/modules/saas/entitlements.service.ts`. |
| Change SMS credit pack prices | [pages/sms/SuperAdminSmsPage.tsx](../frontend/src/pages/sms/SuperAdminSmsPage.tsx)<br>[modules/sms-credits/smsCredits.service.ts](../backend/src/modules/sms-credits/smsCredits.service.ts) | Packs are rows in `SmsCreditPack`; change them at /super-admin/sms. |
| Change the SMS provider | [utils/sms.providers.ts](../backend/src/utils/sms.providers.ts)<br>[utils/sms.service.ts](../backend/src/utils/sms.service.ts) | Every SMS debits the school wallet in `modules/sms-credits`. |
| Change the report card PDF | [modules/results/reportCard.pdf.ts](../backend/src/modules/results/reportCard.pdf.ts)<br>[utils/pdfFonts.ts](../backend/src/utils/pdfFonts.ts) | Bangla fonts are in `backend/assets/fonts/`. |
| Change grade bands / GPA rules | [modules/grading/grading.core.ts](../backend/src/modules/grading/grading.core.ts)<br>[pages/results/gradePoints.ts](../frontend/src/pages/results/gradePoints.ts) | Schools edit their own scales at /grading; the frontend keeps a copy of the math. |
| Change colours or theme | [styles/theme.css](../frontend/src/styles/theme.css)<br>[lib/chartTheme.ts](../frontend/src/lib/chartTheme.ts)<br>[components/ui](../frontend/src/components/ui) | Use the tokens in theme.css rather than hard-coded colours. |
| Add an environment variable | [config/env.ts](../backend/src/config/env.ts) | Declare it in env.ts. Never commit `backend/.env`. |
| Add a background job | [server.ts](../backend/src/server.ts) | Register it in `startSchedulers()`; put the job code in the module's `*.scheduler.ts`. |
| Make something go to Trash instead of hard delete | [modules/trash/trash.registry.ts](../backend/src/modules/trash/trash.registry.ts)<br>[config/softDelete.ts](../backend/src/config/softDelete.ts) | Each deletable type must be in trash.registry.ts. |
| Change login / sign-up rate limits | [app.ts](../backend/src/app.ts) | Limiters live in app.ts, not in the auth module. |
| Change help articles or the in-app What's new | [pages/help/helpArticles.ts](../frontend/src/pages/help/helpArticles.ts)<br>[pages/help/changelog.data.ts](../frontend/src/pages/help/changelog.data.ts) | Frontend only; nothing in the database. |
