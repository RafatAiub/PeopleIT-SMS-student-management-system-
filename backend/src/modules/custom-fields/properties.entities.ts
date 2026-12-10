import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { FeatureKey } from '../permissions/permissions.catalog';

// =============================================================================
// T17 property engine — the objects that can carry properties.
//
// One adapter per object: where its rows live, how a row is scoped to a
// school (and branch), how to show it as a label (record associations), and
// who may read/edit its values through the generic endpoint
// (PATCH /properties/:entity/:id/values). To add an object: add
// `customFields Json?` to its model (additive migration) and one entry here,
// then the same key in frontend/src/lib/properties.ts (OBJECTS).
//
// Skipped on purpose: APPLICATION (online applications are Student rows with
// applicationStatus; they use STUDENT properties), DEPARTMENT/DESIGNATION
// (plain text columns on StaffProfile, not models).
// =============================================================================

export type ObjectCategory = 'students' | 'academics' | 'finance' | 'hr' | 'other';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export interface EntityAdapter {
  key: string;
  label: string;
  labelBn: string;
  category: ObjectCategory;
  /** Prisma delegate name. */
  model: string;
  /** SQL after FROM (alias t is the object's table), constant text. */
  fromSql: string;
  /** SQL column holding the school id, constant text. */
  institutionColumn: string;
  /** Prisma where for one row of this school. */
  where: (institutionId: string, id: string) => Row;
  /** Prisma select for the label (and branch). */
  select: Row;
  labelOf: (row: Row) => string;
  branchOf?: (row: Row) => string | null;
  /** T6 feature whose view/edit rights gate the values. */
  feature?: FeatureKey;
  /** Staff roles that may use the object's values (ADMIN/SUPER_ADMIN always). */
  roles: string[];
}

const name = (r: Row | null | undefined) => [r?.firstName, r?.lastName].filter(Boolean).join(' ').trim();
const inst = (column: string) => column;
const simple = (table: string): Pick<EntityAdapter, 'fromSql' | 'institutionColumn' | 'where'> => ({
  fromSql: `"${table}" t`,
  institutionColumn: inst('t."institutionId"'),
  where: (institutionId, id) => ({ id, institutionId }),
});

const ADAPTERS: EntityAdapter[] = [
  // ── Students & admissions ──
  {
    key: 'STUDENT',
    label: 'Students',
    labelBn: 'শিক্ষার্থী',
    category: 'students',
    model: 'student',
    ...simple('Student'),
    select: {
      id: true,
      firstName: true,
      lastName: true,
      studentId: true,
      branchId: true,
      class: { select: { branchId: true } },
      section: { select: { class: { select: { branchId: true } } } },
    },
    labelOf: (r) => `${name(r)} (${r.studentId})`,
    branchOf: (r) => r.class?.branchId ?? r.section?.class?.branchId ?? r.branchId ?? null,
    feature: 'students',
    roles: ['TEACHER', 'ACCOUNTANT', 'LIBRARIAN'],
  },
  {
    key: 'GUARDIAN',
    label: 'Guardians',
    labelBn: 'অভিভাবক',
    category: 'students',
    model: 'guardian',
    ...simple('Guardian'),
    select: { id: true, firstName: true, lastName: true, phone: true },
    labelOf: (r) => `${name(r)} (${r.phone})`,
    feature: 'guardians',
    roles: ['TEACHER', 'ACCOUNTANT'],
  },
  {
    key: 'FAMILY',
    label: 'Families',
    labelBn: 'পরিবার',
    category: 'students',
    model: 'family',
    ...simple('Family'),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    feature: 'families',
    roles: ['TEACHER', 'ACCOUNTANT', 'MANAGEMENT'],
  },
  {
    key: 'ENQUIRY',
    label: 'Admission enquiries',
    labelBn: 'ভর্তি অনুসন্ধান',
    category: 'students',
    model: 'admissionEnquiry',
    ...simple('AdmissionEnquiry'),
    select: { id: true, studentName: true, phone: true, branchId: true },
    labelOf: (r) => `${r.studentName} (${r.phone})`,
    branchOf: (r) => r.branchId ?? null,
    feature: 'admissions',
    roles: [],
  },
  // ── Academics ──
  {
    key: 'CLASS',
    label: 'Classes',
    labelBn: 'শ্রেণি',
    category: 'academics',
    model: 'class',
    fromSql: '"Class" t JOIN "Branch" b ON b."id" = t."branchId"',
    institutionColumn: 'b."institutionId"',
    where: (institutionId, id) => ({ id, branch: { institutionId } }),
    select: { id: true, name: true, branchId: true },
    labelOf: (r) => r.name,
    branchOf: (r) => r.branchId ?? null,
    feature: 'settings',
    roles: [],
  },
  {
    key: 'SECTION',
    label: 'Sections',
    labelBn: 'শাখা (সেকশন)',
    category: 'academics',
    model: 'section',
    fromSql: '"Section" t JOIN "Class" c ON c."id" = t."classId" JOIN "Branch" b ON b."id" = c."branchId"',
    institutionColumn: 'b."institutionId"',
    where: (institutionId, id) => ({ id, class: { branch: { institutionId } } }),
    select: { id: true, name: true, class: { select: { name: true, branchId: true } } },
    labelOf: (r) => `${r.class?.name ?? ''} ${r.name}`.trim(),
    branchOf: (r) => r.class?.branchId ?? null,
    feature: 'settings',
    roles: [],
  },
  {
    key: 'SUBJECT',
    label: 'Subjects',
    labelBn: 'বিষয়',
    category: 'academics',
    model: 'subject',
    ...simple('Subject'),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    feature: 'settings',
    roles: [],
  },
  {
    key: 'EXAM',
    label: 'Exams',
    labelBn: 'পরীক্ষা',
    category: 'academics',
    model: 'exam',
    ...simple('Exam'),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    feature: 'exams',
    roles: ['TEACHER'],
  },
  {
    key: 'COURSE',
    label: 'Online courses',
    labelBn: 'অনলাইন কোর্স',
    category: 'academics',
    model: 'siteCourse',
    ...simple('SiteCourse'),
    select: { id: true, title: true },
    labelOf: (r) => r.title,
    feature: 'website',
    roles: ['TEACHER'],
  },
  // ── Finance ──
  {
    key: 'FEE_CATEGORY',
    label: 'Fee types',
    labelBn: 'ফি-এর ধরন',
    category: 'finance',
    model: 'feeCategory',
    ...simple('FeeCategory'),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    feature: 'fees',
    roles: ['ACCOUNTANT'],
  },
  {
    key: 'INVOICE',
    label: 'Invoices',
    labelBn: 'ইনভয়েস',
    category: 'finance',
    model: 'invoice',
    ...simple('Invoice'),
    select: { id: true, invoiceNo: true },
    labelOf: (r) => r.invoiceNo,
    feature: 'fees',
    roles: ['ACCOUNTANT'],
  },
  {
    key: 'PAYMENT',
    label: 'Payments',
    labelBn: 'পেমেন্ট',
    category: 'finance',
    model: 'payment',
    fromSql: '"Payment" t JOIN "Invoice" i ON i."id" = t."invoiceId"',
    institutionColumn: 'i."institutionId"',
    where: (institutionId, id) => ({ id, invoice: { institutionId } }),
    select: { id: true, receiptNo: true, amount: true },
    labelOf: (r) => r.receiptNo ?? `${String(r.amount)}`,
    feature: 'fees',
    roles: ['ACCOUNTANT'],
  },
  {
    key: 'CONCESSION',
    label: 'Concessions',
    labelBn: 'ছাড়',
    category: 'finance',
    model: 'concession',
    ...simple('Concession'),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    feature: 'fees',
    roles: ['ACCOUNTANT'],
  },
  {
    key: 'EXPENSE',
    label: 'Income & expenses',
    labelBn: 'আয় ও ব্যয়',
    category: 'finance',
    model: 'ledgerEntry',
    ...simple('LedgerEntry'),
    select: { id: true, kind: true, amount: true, party: true, branchId: true },
    labelOf: (r) => [r.kind, String(r.amount), r.party].filter(Boolean).join(' · '),
    branchOf: (r) => r.branchId ?? null,
    feature: 'fees',
    roles: ['ACCOUNTANT'],
  },
  // ── HR ──
  {
    key: 'TEACHER',
    label: 'Teachers',
    labelBn: 'শিক্ষক',
    category: 'hr',
    model: 'teacher',
    fromSql: '"Teacher" t JOIN "User" u ON u."id" = t."userId"',
    institutionColumn: 'u."institutionId"',
    where: (institutionId, id) => ({ id, user: { institutionId } }),
    select: { id: true, employeeId: true, user: { select: { firstName: true, lastName: true } } },
    labelOf: (r) => `${name(r.user)}${r.employeeId ? ` (${r.employeeId})` : ''}`,
    feature: 'staff',
    roles: [],
  },
  {
    key: 'STAFF',
    label: 'Staff',
    labelBn: 'কর্মী',
    category: 'hr',
    model: 'staffProfile',
    ...simple('StaffProfile'),
    select: { id: true, employeeId: true, user: { select: { firstName: true, lastName: true } } },
    labelOf: (r) => `${name(r.user)}${r.employeeId ? ` (${r.employeeId})` : ''}`,
    feature: 'staff',
    roles: ['ACCOUNTANT'],
  },
  {
    key: 'LEAVE_REQUEST',
    label: 'Leave requests',
    labelBn: 'ছুটির আবেদন',
    category: 'hr',
    model: 'leaveRequest',
    ...simple('LeaveRequest'),
    select: { id: true, startDate: true, applicant: { select: { firstName: true, lastName: true } } },
    labelOf: (r) => `${name(r.applicant)} · ${new Date(r.startDate).toISOString().slice(0, 10)}`,
    feature: 'staff',
    roles: [],
  },
  {
    key: 'PAYROLL',
    label: 'Payroll records',
    labelBn: 'বেতন রেকর্ড',
    category: 'hr',
    model: 'payrollRecord',
    ...simple('PayrollRecord'),
    select: { id: true, payPeriod: true, staff: { select: { user: { select: { firstName: true, lastName: true } } } } },
    labelOf: (r) => `${name(r.staff?.user)} · ${r.payPeriod}`,
    feature: 'staff',
    roles: ['ACCOUNTANT'],
  },
  // ── Other ──
  {
    key: 'INSTITUTION',
    label: 'School',
    labelBn: 'প্রতিষ্ঠান',
    category: 'other',
    model: 'institution',
    fromSql: '"Institution" t',
    institutionColumn: 't."id"',
    where: (institutionId, id) => ({ AND: [{ id }, { id: institutionId }] }),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    feature: 'settings',
    roles: [],
  },
  {
    key: 'BRANCH',
    label: 'Branches',
    labelBn: 'শাখা',
    category: 'other',
    model: 'branch',
    ...simple('Branch'),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    branchOf: (r) => r.id,
    feature: 'settings',
    roles: [],
  },
  {
    key: 'LIBRARY_BOOK',
    label: 'Library books',
    labelBn: 'লাইব্রেরির বই',
    category: 'other',
    model: 'libraryBook',
    ...simple('LibraryBook'),
    select: { id: true, title: true },
    labelOf: (r) => r.title,
    roles: ['LIBRARIAN'],
  },
  {
    key: 'ASSET',
    label: 'Assets',
    labelBn: 'সম্পদ',
    category: 'other',
    model: 'asset',
    ...simple('Asset'),
    select: { id: true, name: true, code: true },
    labelOf: (r) => `${r.name} (${r.code})`,
    roles: ['ACCOUNTANT'],
  },
  {
    key: 'TRANSPORT_VEHICLE',
    label: 'Vehicles',
    labelBn: 'যানবাহন',
    category: 'other',
    model: 'transportVehicle',
    ...simple('TransportVehicle'),
    select: { id: true, registrationNumber: true },
    labelOf: (r) => r.registrationNumber,
    roles: ['TRANSPORT_OFFICER'],
  },
  {
    key: 'TRANSPORT_ROUTE',
    label: 'Transport routes',
    labelBn: 'পরিবহন রুট',
    category: 'other',
    model: 'transportRoute',
    ...simple('TransportRoute'),
    select: { id: true, name: true },
    labelOf: (r) => r.name,
    roles: ['TRANSPORT_OFFICER'],
  },
  {
    key: 'EVENT',
    label: 'Events',
    labelBn: 'ইভেন্ট',
    category: 'other',
    model: 'event',
    ...simple('Event'),
    select: { id: true, title: true },
    labelOf: (r) => r.title,
    feature: 'events',
    roles: [],
  },
  {
    key: 'SUPPORT_TICKET',
    label: 'Support tickets',
    labelBn: 'সাপোর্ট টিকিট',
    category: 'other',
    model: 'supportTicket',
    ...simple('SupportTicket'),
    select: { id: true, subject: true },
    labelOf: (r) => r.subject,
    roles: [],
  },
];

const byKey = new Map(ADAPTERS.map((a) => [a.key, a]));

export const ENTITY_KEYS = ADAPTERS.map((a) => a.key) as [string, ...string[]];

export function getAdapter(key: string): EntityAdapter | undefined {
  return byKey.get(key);
}

export function listAdapters(): EntityAdapter[] {
  return ADAPTERS;
}

export function delegate(adapter: EntityAdapter): any {
  return (prisma as any)[adapter.model];
}

/** FROM … WHERE <school> = $institutionId, for raw usage/uniqueness queries. */
export function scopedFrom(adapter: EntityAdapter, institutionId: string): Prisma.Sql {
  return Prisma.sql`${Prisma.raw(adapter.fromSql)} WHERE ${Prisma.raw(adapter.institutionColumn)} = ${institutionId}`;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
