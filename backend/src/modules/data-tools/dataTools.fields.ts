import { UserRole } from '@prisma/client';
import type { FeatureKey } from '../permissions/permissions.catalog';

// =============================================================================
// Track G data tools — the lists that have filters, saved views, bulk edit,
// bulk delete and (Students) import. One entry per list: its standard fields
// (what can be filtered, sorted and bulk-edited) and who may do what. The
// roles mirror the object's own single-record routes, so a bulk action never
// opens more than the record page already does.
//
// Custom properties (T17) are added at run time from CustomFieldDefinition
// with the field id `cf.<key>`.
// =============================================================================

export type FieldType = 'text' | 'number' | 'date' | 'select' | 'boolean';

export interface FieldOption {
  value: string;
  label: string;
  labelBn?: string;
}

export interface StandardField {
  key: string;
  label: string;
  labelBn: string;
  type: FieldType;
  /** Prisma column on the object's model. */
  column: string;
  /** Column can hold NULL (Prisma refuses `{ col: null }` otherwise). */
  nullable: boolean;
  /** Prisma enum column: no case-insensitive mode. */
  isEnum?: boolean;
  options?: FieldOption[];
  /** Options come from another list (classes, sections, branches). */
  optionsFrom?: 'classes' | 'sections' | 'branches';
  sortable?: boolean;
  /** May be changed for many records at once. */
  bulkEditable?: boolean;
}

export interface EntityTools {
  entity: 'STUDENT' | 'GUARDIAN' | 'ENQUIRY';
  feature: FeatureKey;
  /** Roles that may read the list (and keep views). */
  readRoles: UserRole[];
  editRoles: UserRole[];
  deleteRoles: UserRole[];
  /** null ⇒ no import for this list yet. */
  importRoles: UserRole[] | null;
  fields: StandardField[];
}

const opt = (value: string, label: string, labelBn: string): FieldOption => ({ value, label, labelBn });
const { SUPER_ADMIN, ADMIN, TEACHER, ACCOUNTANT, LIBRARIAN } = UserRole;

const GENDERS = [opt('MALE', 'Male', 'ছেলে'), opt('FEMALE', 'Female', 'মেয়ে'), opt('OTHER', 'Other', 'অন্যান্য')];
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => opt(b, b, b));

const created = (labelBn = 'তৈরির তারিখ'): StandardField => ({
  key: 'createdAt',
  label: 'Created on',
  labelBn,
  type: 'date',
  column: 'createdAt',
  nullable: false,
  sortable: true,
});

export const DATA_TOOLS: EntityTools[] = [
  {
    entity: 'STUDENT',
    feature: 'students',
    readRoles: [SUPER_ADMIN, ADMIN, TEACHER, ACCOUNTANT, LIBRARIAN],
    editRoles: [SUPER_ADMIN, ADMIN, TEACHER],
    deleteRoles: [SUPER_ADMIN, ADMIN],
    importRoles: [SUPER_ADMIN, ADMIN],
    fields: [
      { key: 'firstName', label: 'First name', labelBn: 'নামের প্রথম অংশ', type: 'text', column: 'firstName', nullable: false, sortable: true },
      { key: 'lastName', label: 'Last name', labelBn: 'নামের শেষ অংশ', type: 'text', column: 'lastName', nullable: false, sortable: true },
      { key: 'studentId', label: 'Admission no', labelBn: 'ভর্তি নং', type: 'text', column: 'studentId', nullable: false, sortable: true },
      { key: 'rollNumber', label: 'Roll', labelBn: 'রোল', type: 'text', column: 'rollNumber', nullable: true, sortable: true },
      { key: 'classId', label: 'Class', labelBn: 'শ্রেণি', type: 'select', column: 'classId', nullable: true, optionsFrom: 'classes' },
      {
        key: 'status',
        label: 'Status',
        labelBn: 'অবস্থা',
        type: 'select',
        column: 'status',
        nullable: false,
        sortable: true,
        bulkEditable: true,
        options: [
          opt('ACTIVE', 'Active', 'সক্রিয়'),
          opt('INACTIVE', 'Inactive', 'নিষ্ক্রিয়'),
          opt('GRADUATED', 'Graduated', 'উত্তীর্ণ'),
          opt('TRANSFERRED', 'Transferred', 'বদলি'),
        ],
      },
      { key: 'gender', label: 'Gender', labelBn: 'লিঙ্গ', type: 'select', column: 'gender', nullable: true, options: GENDERS, bulkEditable: true },
      { key: 'bloodGroup', label: 'Blood group', labelBn: 'রক্তের গ্রুপ', type: 'select', column: 'bloodGroup', nullable: true, options: BLOOD, bulkEditable: true },
      { key: 'religion', label: 'Religion', labelBn: 'ধর্ম', type: 'text', column: 'religion', nullable: true, bulkEditable: true },
      { key: 'nationality', label: 'Nationality', labelBn: 'জাতীয়তা', type: 'text', column: 'nationality', nullable: false, bulkEditable: true },
      { key: 'department', label: 'Group / department', labelBn: 'বিভাগ', type: 'text', column: 'department', nullable: true, bulkEditable: true },
      { key: 'phone', label: 'Phone', labelBn: 'ফোন', type: 'text', column: 'phone', nullable: true },
      { key: 'email', label: 'Email', labelBn: 'ইমেইল', type: 'text', column: 'email', nullable: true },
      { key: 'address', label: 'Address', labelBn: 'ঠিকানা', type: 'text', column: 'address', nullable: true },
      { key: 'dateOfBirth', label: 'Date of birth', labelBn: 'জন্ম তারিখ', type: 'date', column: 'dateOfBirth', nullable: true, sortable: true },
      { key: 'admissionDate', label: 'Admission date', labelBn: 'ভর্তির তারিখ', type: 'date', column: 'admissionDate', nullable: false, sortable: true },
      created(),
    ],
  },
  {
    entity: 'GUARDIAN',
    feature: 'guardians',
    readRoles: [SUPER_ADMIN, ADMIN, TEACHER, ACCOUNTANT],
    editRoles: [SUPER_ADMIN, ADMIN],
    deleteRoles: [SUPER_ADMIN, ADMIN],
    importRoles: null,
    fields: [
      { key: 'firstName', label: 'First name', labelBn: 'নামের প্রথম অংশ', type: 'text', column: 'firstName', nullable: false, sortable: true },
      { key: 'lastName', label: 'Last name', labelBn: 'নামের শেষ অংশ', type: 'text', column: 'lastName', nullable: false, sortable: true },
      { key: 'phone', label: 'Phone', labelBn: 'ফোন', type: 'text', column: 'phone', nullable: false, sortable: true },
      { key: 'email', label: 'Email', labelBn: 'ইমেইল', type: 'text', column: 'email', nullable: true, sortable: true },
      {
        key: 'relationship',
        label: 'Relationship',
        labelBn: 'সম্পর্ক',
        type: 'select',
        column: 'relationship',
        nullable: false,
        bulkEditable: true,
        options: [opt('FATHER', 'Father', 'বাবা'), opt('MOTHER', 'Mother', 'মা'), opt('GUARDIAN', 'Guardian', 'অভিভাবক')],
      },
      { key: 'occupation', label: 'Occupation', labelBn: 'পেশা', type: 'text', column: 'occupation', nullable: true, bulkEditable: true },
      { key: 'gender', label: 'Gender', labelBn: 'লিঙ্গ', type: 'select', column: 'gender', nullable: true, options: GENDERS, bulkEditable: true },
      created(),
    ],
  },
  {
    entity: 'ENQUIRY',
    feature: 'admissions',
    readRoles: [SUPER_ADMIN, ADMIN],
    editRoles: [SUPER_ADMIN, ADMIN],
    deleteRoles: [SUPER_ADMIN, ADMIN],
    importRoles: null,
    fields: [
      { key: 'studentName', label: 'Student name', labelBn: 'শিক্ষার্থীর নাম', type: 'text', column: 'studentName', nullable: false, sortable: true },
      { key: 'guardianName', label: 'Guardian name', labelBn: 'অভিভাবকের নাম', type: 'text', column: 'guardianName', nullable: true, sortable: true },
      { key: 'phone', label: 'Phone', labelBn: 'ফোন', type: 'text', column: 'phone', nullable: false },
      { key: 'email', label: 'Email', labelBn: 'ইমেইল', type: 'text', column: 'email', nullable: true },
      { key: 'classInterested', label: 'Class interested', labelBn: 'আগ্রহী শ্রেণি', type: 'text', column: 'classInterested', nullable: true, bulkEditable: true },
      { key: 'source', label: 'Source', labelBn: 'উৎস', type: 'text', column: 'source', nullable: true, bulkEditable: true },
      {
        key: 'status',
        label: 'Status',
        labelBn: 'অবস্থা',
        type: 'select',
        column: 'status',
        nullable: false,
        isEnum: true,
        sortable: true,
        options: [
          opt('NEW', 'New', 'নতুন'),
          opt('CONTACTED', 'Contacted', 'যোগাযোগ করা হয়েছে'),
          opt('VISITED', 'Visited', 'পরিদর্শন করেছে'),
          opt('APPLIED', 'Applied', 'আবেদন করেছে'),
          opt('ENROLLED', 'Enrolled', 'ভর্তি হয়েছে'),
          opt('LOST', 'Lost', 'হারানো'),
        ],
      },
      {
        key: 'priority',
        label: 'Priority',
        labelBn: 'অগ্রাধিকার',
        type: 'select',
        column: 'priority',
        nullable: false,
        sortable: true,
        bulkEditable: true,
        options: [opt('LOW', 'Low', 'কম'), opt('NORMAL', 'Normal', 'সাধারণ'), opt('HIGH', 'High', 'বেশি')],
      },
      { key: 'followUpAt', label: 'Follow-up date', labelBn: 'ফলো-আপের তারিখ', type: 'date', column: 'followUpAt', nullable: true, sortable: true, bulkEditable: true },
      created(),
    ],
  },
];

const byEntity = new Map(DATA_TOOLS.map((t) => [t.entity, t]));

export function toolsFor(entity: string): EntityTools | undefined {
  return byEntity.get(entity as EntityTools['entity']);
}

export const DATA_TOOL_ENTITIES = DATA_TOOLS.map((t) => t.entity) as [string, ...string[]];
