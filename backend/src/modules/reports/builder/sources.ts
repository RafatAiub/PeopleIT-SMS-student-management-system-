import type { FeatureKey, RightAction } from '../../permissions/permissions.catalog';

// =============================================================================
// Report builder — THE whitelist of what a custom report may read.
//
// A client only ever sends a source key and column keys; both are looked up
// here. `path` is a Prisma field path written by us (to-one relations only,
// dot-separated) and is never taken from the request. Each source needs the
// T6 view right of its feature; a column may need an extra right (salary).
// Custom properties (T17) are added per school at run time (see
// builder.service.ts → customColumns), keyed `cf.<key>`.
//
// Pure data: no Prisma, no Express. Keep in step with the frontend labels
// (frontend/src/pages/reports/builder/reportBuilder.api.ts reads them from
// GET /reports/builder/sources, so only this file holds the list).
// =============================================================================

export type ColumnType = 'text' | 'number' | 'date' | 'enum' | 'bool';

export interface ColumnDef {
  label: string;
  labelBn: string;
  type: ColumnType;
  /** Prisma path, dot-separated, through to-one relations only. */
  path: string;
  /** The field itself may be NULL in the database. */
  nullable?: boolean;
  /** enum columns: the allowed values. */
  options?: readonly string[];
  /** Extra right needed to see this column (on top of the source's). */
  permission?: { feature: FeatureKey; action: RightAction };
  /** Custom property: the JSON key inside `path` (path then points at the customFields column). */
  jsonKey?: string;
  /** Sorting needs a real column (custom properties are JSON). Default true. */
  sortable?: boolean;
}

export const SOURCE_KEYS = ['students', 'staff', 'invoices', 'payments', 'attendance', 'exam_results', 'enquiries'] as const;
export type SourceKey = (typeof SOURCE_KEYS)[number];

export interface SourceDef {
  label: string;
  labelBn: string;
  /** T6 feature whose `view` right the caller needs. */
  permission: FeatureKey;
  /** Prisma delegate name. */
  model: string;
  /** Tenancy: the where clause that pins rows to one school (always applied). */
  scope: (institutionId: string) => Record<string, unknown>;
  /** Optional to-one relations on the way to a column (for "is empty"). */
  optionalRelations?: string[];
  /** Default order when the config has no sort. */
  defaultOrder: Record<string, unknown>;
  columns: Record<string, ColumnDef>;
  /** T17 object whose properties become extra columns. */
  customFieldObject?: string;
  /** Prisma path of that object's customFields JSON column. */
  customFieldPath?: string;
}

const NON_STAFF_ROLES = ['STUDENT', 'GUARDIAN', 'SUPER_ADMIN'];
const STAFF_ROLE_OPTIONS = ['ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT'] as const;

const c = (label: string, labelBn: string, type: ColumnType, path: string, extra: Partial<ColumnDef> = {}): ColumnDef => ({ label, labelBn, type, path, ...extra });

/** The student columns repeated on per-student sources, under a prefix path. */
function studentColumns(prefix: string): Record<string, ColumnDef> {
  const p = prefix ? `${prefix}.` : '';
  return {
    student_id: c('Student ID', 'শিক্ষার্থী আইডি', 'text', `${p}studentId`),
    student_first_name: c('First name', 'নামের প্রথম অংশ', 'text', `${p}firstName`),
    student_last_name: c('Last name', 'নামের শেষ অংশ', 'text', `${p}lastName`),
    roll: c('Roll', 'রোল', 'text', `${p}rollNumber`, { nullable: true }),
    class: c('Class', 'শ্রেণি', 'text', `${p}class.name`),
    section: c('Section', 'সেকশন', 'text', `${p}section.name`),
  };
}

export const SOURCES: Record<SourceKey, SourceDef> = {
  students: {
    label: 'Students',
    labelBn: 'শিক্ষার্থী',
    permission: 'students',
    model: 'student',
    scope: (institutionId) => ({ institutionId, deletedAt: null }),
    optionalRelations: ['class', 'section', 'branch'],
    defaultOrder: { studentId: 'asc' },
    customFieldObject: 'STUDENT',
    customFieldPath: 'customFields',
    columns: {
      student_id: c('Student ID', 'শিক্ষার্থী আইডি', 'text', 'studentId'),
      first_name: c('First name', 'নামের প্রথম অংশ', 'text', 'firstName'),
      last_name: c('Last name', 'নামের শেষ অংশ', 'text', 'lastName'),
      name_bn: c('Name (Bangla)', 'নাম (বাংলা)', 'text', 'nameBn', { nullable: true }),
      roll: c('Roll', 'রোল', 'text', 'rollNumber', { nullable: true }),
      class: c('Class', 'শ্রেণি', 'text', 'class.name'),
      section: c('Section', 'সেকশন', 'text', 'section.name'),
      branch: c('Branch', 'শাখা', 'text', 'branch.name'),
      gender: c('Gender', 'লিঙ্গ', 'text', 'gender', { nullable: true }),
      date_of_birth: c('Date of birth', 'জন্ম তারিখ', 'date', 'dateOfBirth', { nullable: true }),
      phone: c('Phone', 'ফোন', 'text', 'phone', { nullable: true }),
      email: c('Email', 'ইমেইল', 'text', 'email', { nullable: true }),
      father_name: c("Father's name", 'পিতার নাম', 'text', 'fatherNameEn', { nullable: true }),
      mother_name: c("Mother's name", 'মাতার নাম', 'text', 'motherNameEn', { nullable: true }),
      blood_group: c('Blood group', 'রক্তের গ্রুপ', 'text', 'bloodGroup', { nullable: true }),
      religion: c('Religion', 'ধর্ম', 'text', 'religion', { nullable: true }),
      district: c('District (present)', 'জেলা (বর্তমান)', 'text', 'presentDistrict', { nullable: true }),
      admission_date: c('Admission date', 'ভর্তির তারিখ', 'date', 'admissionDate'),
      status: c('Status', 'অবস্থা', 'enum', 'status', { options: ['ACTIVE', 'INACTIVE', 'GRADUATED', 'TRANSFERRED'] }),
    },
  },
  staff: {
    label: 'Staff',
    labelBn: 'কর্মী',
    permission: 'staff',
    model: 'user',
    scope: (institutionId) => ({ institutionId, deletedAt: null, role: { notIn: NON_STAFF_ROLES } }),
    optionalRelations: ['staffProfile'],
    defaultOrder: { firstName: 'asc' },
    customFieldObject: 'STAFF',
    customFieldPath: 'staffProfile.customFields',
    columns: {
      first_name: c('First name', 'নামের প্রথম অংশ', 'text', 'firstName'),
      last_name: c('Last name', 'নামের শেষ অংশ', 'text', 'lastName'),
      email: c('Email', 'ইমেইল', 'text', 'email'),
      phone: c('Phone', 'ফোন', 'text', 'phone', { nullable: true }),
      role: c('Role', 'ভূমিকা', 'enum', 'role', { options: STAFF_ROLE_OPTIONS }),
      active: c('Active', 'সক্রিয়', 'bool', 'isActive'),
      last_login: c('Last sign-in', 'সর্বশেষ লগইন', 'date', 'lastLoginAt', { nullable: true }),
      employee_id: c('Employee ID', 'কর্মী আইডি', 'text', 'staffProfile.employeeId', { nullable: true }),
      department: c('Department', 'বিভাগ', 'text', 'staffProfile.department', { nullable: true }),
      designation: c('Designation', 'পদবি', 'text', 'staffProfile.designation', { nullable: true }),
      joining_date: c('Joining date', 'যোগদানের তারিখ', 'date', 'staffProfile.joiningDate', { nullable: true }),
      // Salaries: only for those who may pay them.
      base_salary: c('Base salary', 'মূল বেতন', 'number', 'staffProfile.baseSalary', { permission: { feature: 'staff', action: 'approve' } }),
    },
  },
  invoices: {
    label: 'Invoices',
    labelBn: 'ইনভয়েস',
    permission: 'fees',
    model: 'invoice',
    scope: (institutionId) => ({ institutionId, deletedAt: null }),
    optionalRelations: ['student.class', 'student.section'],
    defaultOrder: { createdAt: 'desc' },
    customFieldObject: 'INVOICE',
    customFieldPath: 'customFields',
    columns: {
      invoice_no: c('Invoice no.', 'ইনভয়েস নং', 'text', 'invoiceNo'),
      ...studentColumns('student'),
      total: c('Total', 'মোট', 'number', 'totalAmount'),
      paid: c('Paid', 'পরিশোধিত', 'number', 'paidAmount'),
      due: c('Due', 'বকেয়া', 'number', 'dueAmount'),
      due_date: c('Due date', 'শেষ তারিখ', 'date', 'dueDate'),
      status: c('Status', 'অবস্থা', 'enum', 'status', { options: ['UNPAID', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED'] }),
      created: c('Created', 'তৈরির তারিখ', 'date', 'createdAt'),
    },
  },
  payments: {
    label: 'Payments',
    labelBn: 'পেমেন্ট',
    permission: 'fees',
    model: 'payment',
    // Payment has no institutionId: it belongs to the school through its invoice.
    scope: (institutionId) => ({ invoice: { institutionId } }),
    optionalRelations: ['invoice.student.class', 'invoice.student.section'],
    defaultOrder: { paidAt: 'desc' },
    customFieldObject: 'PAYMENT',
    customFieldPath: 'customFields',
    columns: {
      receipt_no: c('Receipt no.', 'রসিদ নং', 'text', 'receiptNo', { nullable: true }),
      paid_at: c('Paid on', 'পরিশোধের তারিখ', 'date', 'paidAt'),
      amount: c('Amount', 'পরিমাণ', 'number', 'amount'),
      method: c('Method', 'পদ্ধতি', 'text', 'method'),
      reference: c('Transaction ref.', 'লেনদেন নম্বর', 'text', 'transactionRef', { nullable: true }),
      status: c('Status', 'অবস্থা', 'enum', 'status', { options: ['COMPLETED', 'PENDING', 'FAILED', 'REFUNDED'] }),
      invoice_no: c('Invoice no.', 'ইনভয়েস নং', 'text', 'invoice.invoiceNo'),
      ...studentColumns('invoice.student'),
    },
  },
  attendance: {
    label: 'Attendance (daily)',
    labelBn: 'উপস্থিতি (দৈনিক)',
    permission: 'attendance',
    model: 'attendance',
    scope: (institutionId) => ({ institutionId }),
    optionalRelations: ['student.class', 'student.section'],
    defaultOrder: { date: 'desc' },
    columns: {
      date: c('Date', 'তারিখ', 'date', 'date'),
      status: c('Status', 'অবস্থা', 'enum', 'status', { options: ['PRESENT', 'ABSENT', 'LATE', 'HALF_DAY'] }),
      notes: c('Notes', 'নোট', 'text', 'notes', { nullable: true }),
      ...studentColumns('student'),
    },
  },
  exam_results: {
    label: 'Exam results',
    labelBn: 'পরীক্ষার ফলাফল',
    permission: 'exams',
    model: 'examResult',
    scope: (institutionId) => ({ institutionId }),
    optionalRelations: ['student.class', 'student.section'],
    defaultOrder: { createdAt: 'desc' },
    columns: {
      exam: c('Exam', 'পরীক্ষা', 'text', 'exam.name'),
      exam_date: c('Exam start', 'পরীক্ষা শুরু', 'date', 'exam.startDate'),
      subject: c('Subject', 'বিষয়', 'text', 'subject'),
      marks: c('Marks', 'প্রাপ্ত নম্বর', 'number', 'marksObtained'),
      max_marks: c('Full marks', 'পূর্ণ নম্বর', 'number', 'maxMarks'),
      grade: c('Grade', 'গ্রেড', 'text', 'grade', { nullable: true }),
      grade_point: c('Grade point', 'গ্রেড পয়েন্ট', 'number', 'gradePoint', { nullable: true }),
      absent: c('Absent', 'অনুপস্থিত', 'bool', 'isAbsent'),
      ...studentColumns('student'),
    },
  },
  enquiries: {
    label: 'Admission enquiries',
    labelBn: 'ভর্তি জিজ্ঞাসা',
    permission: 'admissions',
    model: 'admissionEnquiry',
    scope: (institutionId) => ({ institutionId, deletedAt: null }),
    optionalRelations: ['assignedTo', 'stage', 'branch'],
    defaultOrder: { createdAt: 'desc' },
    customFieldObject: 'ENQUIRY',
    customFieldPath: 'customFields',
    columns: {
      student_name: c('Student name', 'শিক্ষার্থীর নাম', 'text', 'studentName'),
      guardian_name: c('Guardian name', 'অভিভাবকের নাম', 'text', 'guardianName', { nullable: true }),
      phone: c('Phone', 'ফোন', 'text', 'phone'),
      email: c('Email', 'ইমেইল', 'text', 'email', { nullable: true }),
      class_interested: c('Class wanted', 'আগ্রহী শ্রেণি', 'text', 'classInterested', { nullable: true }),
      source: c('Source', 'উৎস', 'text', 'source', { nullable: true }),
      status: c('Status', 'অবস্থা', 'enum', 'status', { options: ['NEW', 'CONTACTED', 'VISITED', 'APPLIED', 'ENROLLED', 'LOST'] }),
      stage: c('Stage', 'ধাপ', 'text', 'stage.name'),
      priority: c('Priority', 'অগ্রাধিকার', 'text', 'priority'),
      assigned_to: c('Assigned to', 'দায়িত্বপ্রাপ্ত', 'text', 'assignedTo.firstName'),
      branch: c('Branch', 'শাখা', 'text', 'branch.name'),
      follow_up: c('Follow-up', 'ফলো-আপ', 'date', 'followUpAt', { nullable: true }),
      created: c('Created', 'তৈরির তারিখ', 'date', 'createdAt'),
    },
  },
};

export function isSourceKey(v: unknown): v is SourceKey {
  return typeof v === 'string' && (SOURCE_KEYS as readonly string[]).includes(v);
}

/** Custom saved-view keys: `custom:<source>`. */
export const CUSTOM_PREFIX = 'custom:';
export const customKeyOf = (source: SourceKey) => `${CUSTOM_PREFIX}${source}`;
export function sourceOfCustomKey(reportKey: string): SourceKey | null {
  if (!reportKey.startsWith(CUSTOM_PREFIX)) return null;
  const s = reportKey.slice(CUSTOM_PREFIX.length);
  return isSourceKey(s) ? s : null;
}

/** T17 property type → builder column type; null = not offered (files, links to records, formulas). */
export function customFieldColumnType(propertyType: string): ColumnType | null {
  switch (propertyType) {
    case 'number':
    case 'currency':
    case 'percent':
      return 'number';
    case 'date':
    case 'datetime':
      return 'date';
    case 'boolean':
      return 'bool';
    case 'select':
    case 'radio':
      return 'enum';
    case 'text':
    case 'textarea':
    case 'phone':
    case 'email':
    case 'url':
    case 'multiselect':
    case 'autoId':
      return 'text';
    default:
      return null;
  }
}
