/* eslint-disable no-console */
// =============================================================================
// Showcase seed — turns the local "Dhaka City School" (slug 102030) demo
// tenant into a believable, busy Bangladeshi school for product screenshots.
//
// Run (from backend/):
//   set SKIP_DOTENV=true
//   set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_showcase
//   npx ts-node --transpile-only scripts/seed-showcase.ts
//
// Safety:
//   • Refuses to run unless DATABASE_URL points at localhost:5433/sms_showcase.
//     It never reads backend/.env (the URL is passed to Prisma explicitly).
//   • Re-runnable: every row it creates has an id starting with "sc-" and is
//     deleted first on the next run. Rows it does not own are left alone
//     (a few settings rows are upserted: module switches, manual-pay numbers,
//     Hifz/character settings).
//   • Deterministic: a fixed-seed PRNG; dates are relative to "today" (or
//     SHOWCASE_TODAY=YYYY-MM-DD).
// =============================================================================

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Prisma, PrismaClient } from '@prisma/client';
import { SURAHS, JUZ_STARTS } from '../src/modules/hifz/quran.data';
import { DEFAULT_CONFIG as HIFZ_DEFAULT_CONFIG } from '../src/modules/hifz/hifz.logic';
import { DEFAULT_TRAITS, DEFAULT_BADGES } from '../src/modules/character/character.logic';
import { computePayrollBreakdown } from '../src/modules/payroll-components/payroll.logic';
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '../src/modules/ledger/ledger.logic';

const SHOWCASE_URL = 'postgresql://sms_user:sms_pass@localhost:5433/sms_showcase';
const DB_URL = process.env.DATABASE_URL || SHOWCASE_URL;
if (!/@localhost:5433\/sms_showcase(\?|$)/.test(DB_URL) && !/@127\.0\.0\.1:5433\/sms_showcase(\?|$)/.test(DB_URL)) {
  console.error('Refusing to run: DATABASE_URL must be the local sms_showcase database (localhost:5433/sms_showcase).');
  process.exit(1);
}
const prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });

const SLUG = '102030';
// Id prefix of every showcase row. NOTE: Prisma's `startsWith` becomes SQL
// LIKE 'prefix%' without escaping, so the prefix must not contain `_` or `%`
// (an earlier `sc_` matched `schooladmin-1`).
const P = 'sc-';
if (/[_%]/.test(P)) throw new Error('Showcase id prefix must not contain LIKE wildcards');

// ── Deterministic PRNG ──────────────────────────────────────────────────────
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261203);
const ri = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const chance = (p: number) => rand() < p;
function gauss(mean: number, sd: number) {
  const u = Math.max(rand(), 1e-9);
  const v = rand();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function weighted<T>(items: Array<[T, number]>): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of items) {
    if ((r -= w) <= 0) return v;
  }
  return items[items.length - 1][0];
}
const pad = (n: number, w: number) => String(n).padStart(w, '0');
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
function trx(len: number) {
  let s = '';
  while (s.length < len) s += ALNUM[Math.floor(rand() * ALNUM.length)];
  if (!/\d/.test(s)) s = s.slice(0, -1) + String(ri(0, 9));
  return s;
}

// ── Dates ──────────────────────────────────────────────────────────────────
const TODAY = (() => {
  const raw = process.env.SHOWCASE_TODAY;
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return new Date(`${raw}T00:00:00.000Z`);
  // Asia/Dhaka calendar date
  const dhaka = new Date(Date.now() + 6 * 3600 * 1000);
  return new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), dhaka.getUTCDate()));
})();
const DAY = 86400000;
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(Date.UTC(y, m - 1, day, h, min));
const addDays = (dt: Date, n: number) => new Date(dt.getTime() + n * DAY);
const ymd = (dt: Date) => dt.toISOString().slice(0, 10);
/** Dhaka office hours (10:00–16:00 local) on the given UTC date. */
const officeTime = (dt: Date) => new Date(dt.getTime() + (ri(4, 9) * 60 + ri(0, 59)) * 60000);

function lastSchoolDays(n: number): Date[] {
  const out: Date[] = [];
  let cur = TODAY;
  while (out.length < n) {
    if (cur.getUTCDay() !== 5) out.push(cur); // Friday is the weekly holiday
    cur = addDays(cur, -1);
  }
  return out.reverse();
}

// ── Names ──────────────────────────────────────────────────────────────────
const BOY = ['Tahmid', 'Arif', 'Rafsan', 'Ayaan', 'Rayhan', 'Sabbir', 'Nafis', 'Tanvir', 'Shahriar', 'Fahim', 'Mahir', 'Zarif', 'Rakib', 'Siam', 'Abrar', 'Tasin', 'Nahid', 'Imtiaz', 'Rifat', 'Sakib', 'Tamim', 'Adnan', 'Farhan', 'Junaid', 'Arian', 'Saad', 'Labib', 'Mubin', 'Ishraq', 'Rayan', 'Yasin', 'Anik', 'Mehedi', 'Shoaib', 'Ehsan', 'Nayeem', 'Rahat', 'Sajid', 'Tausif', 'Wasif', 'Arham', 'Ibrahim', 'Musa', 'Yusuf', 'Zayan', 'Fardin', 'Saif', 'Rizwan', 'Asif', 'Tahsin'];
const GIRL = ['Nusrat', 'Ayesha', 'Fatema', 'Sumaiya', 'Tasnim', 'Nabila', 'Raisa', 'Lamia', 'Sadia', 'Farzana', 'Maliha', 'Anika', 'Tahsina', 'Mithila', 'Jannatul', 'Sanjida', 'Afrin', 'Nowshin', 'Ishrat', 'Tanjila', 'Rumana', 'Sharmin', 'Mahjabin', 'Nafisa', 'Zarin', 'Ariba', 'Humaira', 'Samiha', 'Tabassum', 'Raida', 'Mehjabin', 'Fariha', 'Labiba', 'Umme', 'Sabiha', 'Maisha', 'Tasfia', 'Nazifa', 'Adiba', 'Safa', 'Marwa', 'Rafia', 'Habiba', 'Tanha', 'Jarin', 'Prova', 'Moumita', 'Nishat', 'Orin', 'Sinthia'];
const FATHER_FIRST = ['Mohammad Arif', 'Abdul Karim', 'Mizanur', 'Shahidul', 'Kamal', 'Jahangir', 'Anisur', 'Rafiqul', 'Mostafizur', 'Habibur', 'Nazrul', 'Golam', 'Aminul', 'Mahbubur', 'Saiful', 'Zahidul', 'Monirul', 'Faruk', 'Delwar', 'Shafiqul', 'Mamun', 'Masud', 'Khairul', 'Tariqul', 'Obaidul', 'Rezaul', 'Abul Kalam', 'Ashraful', 'Moinul', 'Sohel'];
const MOTHER_FIRST = ['Nasrin', 'Shirin', 'Rokeya', 'Salma', 'Parvin', 'Shahnaz', 'Rehana', 'Laila', 'Kohinoor', 'Rina', 'Sultana', 'Fahmida', 'Rubina', 'Taslima', 'Hasina', 'Jesmin', 'Morium', 'Shamima', 'Dilruba', 'Farida'];
const SURNAME = ['Hossain', 'Rahman', 'Islam', 'Ahmed', 'Khan', 'Chowdhury', 'Sarker', 'Uddin', 'Hasan', 'Mahmud', 'Kabir', 'Alam', 'Haque', 'Bhuiyan', 'Siddique', 'Talukder', 'Miah', 'Molla', 'Sheikh', 'Howlader', 'Majumder', 'Karim', 'Mollik', 'Patwary', 'Akand', 'Bepari', 'Mridha', 'Sikder'];
const HINDU_SURNAME = ['Das', 'Saha', 'Roy', 'Ghosh', 'Paul', 'Dey'];
const HINDU_BOY = ['Sourav', 'Pritom', 'Arnab', 'Joy', 'Shuvo', 'Anirban'];
const HINDU_GIRL = ['Ananya', 'Prapti', 'Tithi', 'Puja', 'Shreya', 'Debjani'];
const HINDU_FATHER = ['Subrata', 'Tapan', 'Bimal', 'Ashok', 'Pradip', 'Gautam'];
const AREAS = ['Mirpur-10', 'Mirpur-2', 'Pallabi', 'Kazipara', 'Shewrapara', 'Agargaon', 'Mohammadpur', 'Shyamoli', 'Kallyanpur', 'Rupnagar', 'Ibrahimpur', 'Kafrul', 'Section-6, Mirpur', 'Senpara Parbata', 'Monipur'];
const OCCUPATIONS = ['Businessman', 'Govt. Service', 'Private Service', 'Banker', 'Doctor', 'Engineer', 'Teacher', 'Shop Owner', 'Garments Merchandiser', 'Driver', 'Expatriate (KSA)', 'Lawyer', 'NGO Officer', 'Police', 'Homemaker'];
const BLOOD = ['A+', 'B+', 'O+', 'AB+', 'O+', 'B+', 'A-', 'O-', 'B-'];

const usedPhones = new Set<string>();
function phone(): string {
  for (;;) {
    const p = `01${pick(['3', '7', '7', '8', '9', '6', '5', '4'])}${pad(ri(0, 99999999), 8)}`;
    if (!usedPhones.has(p) && p !== '01711000000' && p !== '01811000000') {
      usedPhones.add(p);
      return p;
    }
  }
}
const canonical = (p: string) => `88${p}`;

// ── Classes / fees ─────────────────────────────────────────────────────────
const CLASS_PLAN: Array<{ name: string; count: number; sections: string[]; fee: number; birthYear: number }> = [
  { name: 'KG', count: 24, sections: ['A'], fee: 1200, birthYear: 2021 },
  { name: 'Nursery', count: 26, sections: ['A'], fee: 1300, birthYear: 2020 },
  { name: 'Junior One', count: 28, sections: ['A', 'B'], fee: 1400, birthYear: 2019 },
  { name: 'Class 1', count: 30, sections: ['A', 'B'], fee: 1600, birthYear: 2019 },
  { name: 'Class 2', count: 30, sections: ['A', 'B'], fee: 1700, birthYear: 2018 },
  { name: 'Class 3', count: 30, sections: ['A', 'B'], fee: 1800, birthYear: 2017 },
  { name: 'Class 4', count: 30, sections: ['A', 'B'], fee: 2000, birthYear: 2016 },
  { name: 'Class 5', count: 30, sections: ['A', 'B'], fee: 2200, birthYear: 2015 },
  { name: 'Class 6', count: 36, sections: ['A', 'B', 'C'], fee: 2500, birthYear: 2014 },
  { name: 'Class 7', count: 36, sections: ['A', 'B', 'C'], fee: 2700, birthYear: 2013 },
  { name: 'Class 8', count: 36, sections: ['A', 'B', 'C'], fee: 2900, birthYear: 2012 },
  { name: 'Class 9', count: 36, sections: ['A', 'B', 'C'], fee: 3200, birthYear: 2011 },
  { name: 'Class 10', count: 36, sections: ['A', 'B', 'C'], fee: 3500, birthYear: 2010 },
];
const FEE_MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const MONTH_NAME: Record<string, string> = { '07': 'July', '08': 'August', '09': 'September', '10': 'October', '11': 'November', '12': 'December' };

// =============================================================================
async function cleanup(instId: string) {
  const sc = { startsWith: P };
  await cleanupExtras(instId);
  const scStudents = { studentId: sc };
  const scInvoices = await prisma.invoice.findMany({ where: { institutionId: instId, id: sc }, select: { id: true } });
  const invIds = scInvoices.map((i) => i.id);

  await prisma.studentFeeSubmission.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { invoiceId: { in: invIds } }] } });
  const pays = await prisma.payment.findMany({ where: { OR: [{ id: sc }, { invoiceId: { in: invIds } }] }, select: { id: true } });
  const payIds = pays.map((p) => p.id);
  await prisma.paymentReversal.deleteMany({ where: { paymentId: { in: payIds } } }).catch(() => undefined);
  await prisma.familyPaymentAllocation.deleteMany({ where: { OR: [{ paymentId: { in: payIds } }, { invoiceId: { in: invIds } }] } }).catch(() => undefined);
  await prisma.feePaymentTransaction.deleteMany({ where: { OR: [{ paymentId: { in: payIds } }, { invoiceId: { in: invIds } }] } }).catch(() => undefined);
  await prisma.payment.deleteMany({ where: { id: { in: payIds } } });
  await prisma.invoiceFine.deleteMany({ where: { invoiceId: { in: invIds } } }).catch(() => undefined);
  await prisma.feeRefund.deleteMany({ where: { invoiceId: { in: invIds } } }).catch(() => undefined);
  await prisma.feeAdjustment.deleteMany({ where: { invoiceId: { in: invIds } } }).catch(() => undefined);
  await prisma.invoicePeriod.deleteMany({ where: { invoiceId: { in: invIds } } });
  await prisma.invoiceItem.deleteMany({ where: { invoiceId: { in: invIds } } });
  await prisma.invoice.deleteMany({ where: { id: { in: invIds } } });
  await prisma.classFee.deleteMany({ where: { institutionId: instId, id: sc } });

  await prisma.attendance.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents] } });
  await prisma.staffAttendance.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { staffUserId: sc }] } });
  await prisma.subjectAttendance.deleteMany({ where: { institutionId: instId, studentId: sc } });

  await prisma.examResult.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { examId: sc }, scStudents] } });
  await prisma.examTimetable.deleteMany({ where: { institutionId: instId, examId: sc } });
  await prisma.exam.deleteMany({ where: { institutionId: instId, id: sc } });
  const scScales = await prisma.gradingScale.findMany({ where: { institutionId: instId, id: sc }, select: { id: true } });
  await prisma.gradeBand.deleteMany({ where: { gradingScaleId: { in: scScales.map((s) => s.id) } } });
  await prisma.gradingScale.deleteMany({ where: { id: { in: scScales.map((s) => s.id) } } });

  await prisma.hifzEntry.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents, { halaqaId: sc }] } });
  await prisma.hifzParaProgress.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents] } });
  await prisma.hifzEnrollment.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents, { halaqaId: sc }] } });
  await prisma.hifzHalaqa.deleteMany({ where: { institutionId: instId, id: sc } });

  await prisma.characterPointEntry.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents] } });
  await prisma.characterAward.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents, { badgeId: sc }] } });
  await prisma.characterScore.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents, { periodId: sc }, { traitId: sc }] } });
  await prisma.characterComment.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents, { periodId: sc }] } });
  await prisma.characterPeriod.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.characterBadge.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.characterTrait.deleteMany({ where: { institutionId: instId, id: sc } });

  await prisma.donationDisbursement.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { fundId: sc }] } });
  await prisma.donation.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { fundId: sc }] } });
  await prisma.recurringDonation.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { fundId: sc }] } });
  await prisma.crmContact.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { donorId: sc }, { enquiryId: sc }] } });
  await prisma.donationCampaign.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.donor.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.donationFund.deleteMany({ where: { institutionId: instId, id: sc } });

  await prisma.crmTask.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { enquiryId: sc }] } });
  await prisma.crmActivity.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { enquiryId: sc }] } });
  await prisma.admissionEnquiry.deleteMany({ where: { institutionId: instId, id: sc } });

  await prisma.notice.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.event.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.holiday.deleteMany({ where: { institutionId: instId, id: sc } });

  await prisma.aiDraft.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.aiInteraction.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.knowledgeDocument.deleteMany({ where: { institutionId: instId, id: sc } });

  // People
  await prisma.familyStudent.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, scStudents] } });
  await prisma.familyGuardian.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { guardianId: sc }] } });
  await prisma.familyNote.deleteMany({ where: { institutionId: instId, familyId: sc } });
  await prisma.family.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.guardianStudent.deleteMany({ where: { OR: [scStudents, { guardianId: sc }] } });
  await prisma.studentFeeStatus.deleteMany({ where: { institutionId: instId, studentId: sc } });
  await prisma.feeDuesReminderLog.deleteMany({ where: { institutionId: instId, studentId: sc } }).catch(() => undefined);
  await prisma.studentFeeProfile.deleteMany({ where: { institutionId: instId, studentId: sc } });
  await prisma.libraryIssue.deleteMany({ where: { institutionId: instId, studentId: sc } });
  await prisma.transportAssignment.deleteMany({ where: { institutionId: instId, studentId: sc } });
  await prisma.idCard.deleteMany({ where: { institutionId: instId, studentId: sc } }).catch(() => undefined);
  await prisma.student.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.guardian.deleteMany({ where: { institutionId: instId, id: sc } });

  await prisma.section.updateMany({ where: { classTeacherId: sc }, data: { classTeacherId: null } });
  await prisma.timetableSlot.deleteMany({ where: { institutionId: instId, OR: [{ id: sc }, { teacherId: sc }] } });
  await prisma.staffProfile.deleteMany({ where: { institutionId: instId, id: sc } });
  await prisma.teacher.deleteMany({ where: { id: sc } });
  const scUsers = { userId: sc };
  await prisma.refreshToken.deleteMany({ where: scUsers });
  await prisma.auditLog.deleteMany({ where: scUsers });
  await prisma.notificationDelivery.deleteMany({ where: { notification: { recipientUserId: sc } } }).catch(() => undefined);
  await prisma.notification.deleteMany({ where: { recipientUserId: sc } });
  await prisma.notificationPreference.deleteMany({ where: scUsers }).catch(() => undefined);
  await prisma.aiInteraction.deleteMany({ where: scUsers });
  await prisma.user.deleteMany({ where: { institutionId: instId, id: sc } });
}

async function chunked<T>(rows: T[], fn: (batch: T[]) => Promise<unknown>, size = 1000) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

// =============================================================================
async function main() {
  const inst = await prisma.institution.findUnique({ where: { slug: SLUG } });
  if (!inst) throw new Error(`Institution ${SLUG} not found`);
  const I = inst.id;
  console.log(`Showcase seed for ${inst.name} (${I}), today = ${ymd(TODAY)}`);

  console.log('Cleaning previous showcase rows…');
  await cleanup(I);

  const branch = await prisma.branch.findFirst({ where: { institutionId: I }, orderBy: { createdAt: 'asc' } });
  const year = await prisma.academicYear.findFirst({ where: { institutionId: I, isCurrent: true } });
  const admin = await prisma.user.findFirst({ where: { institutionId: I, role: 'ADMIN' }, orderBy: { createdAt: 'asc' } });
  if (!branch || !year || !admin) throw new Error('Branch / current session / admin missing — run the base + demo seeds first.');
  const classes = await prisma.class.findMany({ where: { branch: { institutionId: I } }, include: { sections: true } });
  const classByName = new Map(classes.map((c) => [c.name, c]));
  const tuitionCat = await prisma.feeCategory.findFirst({ where: { institutionId: I, frequency: 'MONTHLY', name: { contains: 'Tuition' } } });
  if (!tuitionCat) throw new Error('Monthly tuition fee category missing');
  const passwordHash = await bcrypt.hash('admin123', 10);

  // ── 0. Module switches (all on) + settings rows ──────────────────────────
  const modules = { ...((inst.modules as Record<string, boolean>) ?? {}), 'islamic.donations': true, 'islamic.character': true, 'islamic.hifz': true, tutor_payouts: true, appointments: true, mailbox: true };
  await prisma.institution.update({
    where: { id: I },
    data: {
      modules,
      nameBn: inst.nameBn ?? 'ঢাকা সিটি স্কুল',
      phone: inst.phone ?? '01711000000',
      contactPhone: inst.contactPhone ?? '01711000000',
      contactEmail: inst.contactEmail ?? 'info@dhakacityschool.edu.bd',
      establishedYear: inst.establishedYear ?? 1998,
      eiin: inst.eiin ?? '108234',
    },
  });

  // ── 1. Staff (teachers + office) ────────────────────────────────────────
  type StaffSeed = { first: string; last: string; role: 'TEACHER' | 'ACCOUNTANT' | 'LIBRARIAN' | 'MANAGEMENT'; subject?: string; qual?: string; designation: string; salary: number; gender: 'Male' | 'Female'; hifz?: boolean };
  const STAFF: StaffSeed[] = [
    { first: 'Shahnaz', last: 'Parvin', role: 'TEACHER', subject: 'Bangla', qual: 'MA in Bangla, Dhaka University', designation: 'Senior Teacher', salary: 42000, gender: 'Female' },
    { first: 'Mahbubul', last: 'Alam', role: 'TEACHER', subject: 'Physics', qual: 'MSc in Physics, Jahangirnagar University', designation: 'Senior Teacher', salary: 45000, gender: 'Male' },
    { first: 'Nazma', last: 'Akter', role: 'TEACHER', subject: 'English', qual: 'MA in English, Jagannath University', designation: 'Assistant Teacher', salary: 32000, gender: 'Female' },
    { first: 'Tariqul', last: 'Islam', role: 'TEACHER', subject: 'Mathematics', qual: 'MSc in Applied Mathematics', designation: 'Assistant Teacher', salary: 34000, gender: 'Male' },
    { first: 'Rumana', last: 'Ahmed', role: 'TEACHER', subject: 'Biology', qual: 'MSc in Zoology', designation: 'Assistant Teacher', salary: 33000, gender: 'Female' },
    { first: 'Habibullah', last: 'Bahar', role: 'TEACHER', subject: 'Chemistry', qual: 'MSc in Chemistry, BUET', designation: 'Senior Teacher', salary: 44000, gender: 'Male' },
    { first: 'Sharmin', last: 'Sultana', role: 'TEACHER', subject: 'ICT', qual: 'BSc in CSE, AIUB', designation: 'ICT Instructor', salary: 35000, gender: 'Female' },
    { first: 'Abdul', last: 'Mannan', role: 'TEACHER', subject: 'Religious & Moral Education', qual: 'Kamil (Hadith), Islamic Arabic University', designation: 'Assistant Teacher', salary: 30000, gender: 'Male' },
    { first: 'Farzana', last: 'Haque', role: 'TEACHER', subject: 'Bangladesh and Global Studies', qual: 'MSS in Political Science', designation: 'Assistant Teacher', salary: 31000, gender: 'Female' },
    { first: 'Kamrun', last: 'Nahar', role: 'TEACHER', subject: 'Primary (All subjects)', qual: 'BEd, MA in Education', designation: 'Primary Teacher', salary: 26000, gender: 'Female' },
    { first: 'Moushumi', last: 'Begum', role: 'TEACHER', subject: 'Pre-primary', qual: 'BA, Diploma in Early Childhood', designation: 'Pre-primary Teacher', salary: 22000, gender: 'Female' },
    { first: 'Rezaul', last: 'Karim', role: 'TEACHER', subject: 'Accounting', qual: 'MBA (Accounting), Dhaka University', designation: 'Assistant Teacher', salary: 33000, gender: 'Male' },
    { first: 'Jesmin', last: 'Ara', role: 'TEACHER', subject: 'Geography', qual: 'MSc in Geography', designation: 'Assistant Teacher', salary: 30000, gender: 'Female' },
    { first: 'Anisur', last: 'Rahman', role: 'TEACHER', subject: 'Physical Education', qual: 'BPEd', designation: 'Sports Teacher', salary: 25000, gender: 'Male' },
    { first: 'Hafez Maulana Abdullah', last: 'Al Mamun', role: 'TEACHER', subject: "Qur'an / Hifz", qual: 'Hafez, Dawrah-e-Hadith', designation: 'Hifz Teacher', salary: 28000, gender: 'Male', hifz: true },
    { first: 'Hafez Qari Mohammad', last: 'Yusuf', role: 'TEACHER', subject: "Qur'an / Tajweed", qual: 'Hafez, Qari (Tajweed)', designation: 'Hifz Teacher', salary: 27000, gender: 'Male', hifz: true },
    { first: 'Hafeza Umme', last: 'Kulsum', role: 'TEACHER', subject: "Qur'an / Hifz (girls)", qual: 'Hafeza, Alima', designation: 'Hifz Teacher', salary: 26000, gender: 'Female', hifz: true },
    { first: 'Golam', last: 'Mostafa', role: 'ACCOUNTANT', designation: 'Accountant', salary: 30000, gender: 'Male' },
    { first: 'Selina', last: 'Yasmin', role: 'LIBRARIAN', designation: 'Librarian', salary: 22000, gender: 'Female' },
    { first: 'Ashraful', last: 'Kabir', role: 'MANAGEMENT', designation: 'Admission & Office Officer', salary: 28000, gender: 'Male' },
  ];
  const staffUsers: Array<{ id: string; teacherId?: string; seed: StaffSeed }> = [];
  const userRows: Prisma.UserCreateManyInput[] = [];
  const teacherRows: Prisma.TeacherCreateManyInput[] = [];
  const staffProfileRows: Prisma.StaffProfileCreateManyInput[] = [];
  STAFF.forEach((s, i) => {
    const id = `${P}u_staff_${pad(i + 1, 2)}`;
    const emailName = `${s.first.split(' ').pop()!}.${s.last.replace(/\s+/g, '')}`.toLowerCase();
    const ph = phone();
    userRows.push({ id, institutionId: I, branchId: branch.id, email: `${emailName}@dhakacityschool.edu.bd`, passwordHash, role: s.role, firstName: s.first, lastName: s.last, phone: canonical(ph), emailVerifiedAt: new Date() });
    const entry: { id: string; teacherId?: string; seed: StaffSeed } = { id, seed: s };
    const joining = d(ri(2008, 2024), ri(1, 12), ri(1, 28));
    if (s.role === 'TEACHER') {
      entry.teacherId = `${P}t_${pad(i + 1, 2)}`;
      teacherRows.push({ id: entry.teacherId, userId: id, qualification: s.qual, subjectExpertise: s.subject, joiningDate: joining, employeeId: `DCS-T-${pad(100 + i, 3)}`, gender: s.gender.toUpperCase(), address: `${pick(AREAS)}, Dhaka` });
    }
    staffProfileRows.push({ id: `${P}sp_${pad(i + 1, 2)}`, institutionId: I, userId: id, employeeId: `DCS-${s.role === 'TEACHER' ? 'T' : 'S'}-${pad(100 + i, 3)}`, department: s.role === 'TEACHER' ? (s.hifz ? 'Hifz Department' : 'Academic') : 'Administration', designation: s.designation, joiningDate: joining, baseSalary: Math.round((s.salary * 0.6) / 500) * 500, gender: s.gender.toUpperCase(), address: `${pick(AREAS)}, Dhaka` });
    staffUsers.push(entry);
  });
  // Staff profiles for the 5 existing demo teachers (if they have none).
  const existingTeachers = await prisma.teacher.findMany({ where: { user: { institutionId: I }, id: { not: { startsWith: P } } }, include: { user: { include: { staffProfile: true } } } });
  existingTeachers.forEach((t, i) => {
    if (!t.user.staffProfile) {
      staffProfileRows.push({ id: `${P}sp_ex_${i + 1}`, institutionId: I, userId: t.userId, employeeId: `DCS-T-${pad(10 + i, 3)}`, department: 'Academic', designation: 'Senior Teacher', joiningDate: d(2012 + i, 1, 15), baseSalary: 26000 + i * 1000, gender: i % 2 ? 'FEMALE' : 'MALE' });
    }
  });
  // Guardian user accounts for some showcase families are added below.
  await prisma.user.createMany({ data: userRows });
  await prisma.teacher.createMany({ data: teacherRows });
  const accountantId = staffUsers.find((s) => s.seed.role === 'ACCOUNTANT')!.id;
  const officerId = staffUsers.find((s) => s.seed.role === 'MANAGEMENT')!.id;
  const hifzTeachers = staffUsers.filter((s) => s.seed.hifz);
  const allTeacherIds = [...existingTeachers.map((t) => t.id), ...staffUsers.filter((s) => s.teacherId && !s.seed.hifz).map((s) => s.teacherId!)];

  // ── 2. Students, guardians, families ────────────────────────────────────
  type Slot = { cls: (typeof CLASS_PLAN)[number] };
  const slots: Slot[] = [];
  for (const c of CLASS_PLAN) for (let k = 0; k < c.count; k++) slots.push({ cls: c });
  shuffle(slots);

  type Kid = { id: string; first: string; last: string; gender: 'Male' | 'Female'; cls: (typeof CLASS_PLAN)[number]; payer: 'good' | 'mixed' | 'late'; famIdx: number; religion: string };
  type Fam = { idx: number; guardianId: string; guardianUserId?: string; fatherFirst: string; last: string; phone: string; kids: Kid[]; existing?: boolean; motherFirst: string; hindu: boolean };
  const kids: Kid[] = [];
  const fams: Fam[] = [];
  const existingGuardians = await prisma.guardian.findMany({ where: { institutionId: I, userId: { in: [`user-guardian-1-${SLUG}`, `user-guardian-2-${SLUG}`, `user-guardian-3-${SLUG}`] } }, orderBy: { userId: 'asc' } });
  let s = 0;
  let kidNo = 0;
  while (s < slots.length) {
    const idx = fams.length;
    const forced = idx < 3 && existingGuardians[idx];
    const size = forced ? 2 : weighted([[1, 52], [2, 36], [3, 12]]);
    const hindu = !forced && chance(0.08);
    const last = forced ? existingGuardians[idx].lastName === 'Begum' ? 'Rahman' : existingGuardians[idx].lastName : hindu ? pick(HINDU_SURNAME) : pick(SURNAME);
    const fam: Fam = {
      idx,
      guardianId: forced ? existingGuardians[idx].id : `${P}g_${pad(idx + 1, 4)}`,
      guardianUserId: forced ? existingGuardians[idx].userId ?? undefined : undefined,
      fatherFirst: hindu ? pick(HINDU_FATHER) : pick(FATHER_FIRST),
      motherFirst: pick(MOTHER_FIRST),
      last,
      phone: forced ? existingGuardians[idx].phone : phone(),
      kids: [],
      existing: !!forced,
      hindu,
    };
    const payer: Kid['payer'] = forced ? 'good' : weighted([['good', 78], ['mixed', 14], ['late', 8]]);
    for (let k = 0; k < size && s < slots.length; k++, s++) {
      const gender: 'Male' | 'Female' = chance(0.52) ? 'Male' : 'Female';
      kidNo++;
      const first = hindu ? (gender === 'Male' ? pick(HINDU_BOY) : pick(HINDU_GIRL)) : gender === 'Male' ? pick(BOY) : pick(GIRL);
      const kidLast = gender === 'Female' && !hindu && chance(0.35) ? pick(['Akter', 'Jahan', 'Khatun', 'Sultana', 'Islam', 'Rahman']) : last;
      const kid: Kid = { id: `${P}s_${pad(kidNo, 4)}`, first, last: kidLast, gender, cls: slots[s].cls, payer: forced && k === 1 ? 'mixed' : payer, famIdx: idx, religion: hindu ? 'Hinduism' : 'Islam' };
      fam.kids.push(kid);
      kids.push(kid);
    }
    fams.push(fam);
  }

  // Sections + roll numbers (alphabetical inside each section).
  const bySection = new Map<string, Kid[]>();
  const kidSection = new Map<string, string>();
  for (const c of CLASS_PLAN) {
    const cls = classByName.get(c.name);
    if (!cls) throw new Error(`Class ${c.name} not found`);
    const ks = kids.filter((k) => k.cls.name === c.name).sort((a, b) => (a.first + a.last).localeCompare(b.first + b.last));
    ks.forEach((k, i) => {
      const secName = c.sections[i % c.sections.length];
      const sec = cls.sections.find((x) => x.name === secName);
      if (!sec) throw new Error(`Section ${c.name}-${secName} missing`);
      kidSection.set(k.id, sec.id);
      const arr = bySection.get(sec.id) ?? [];
      arr.push(k);
      bySection.set(sec.id, arr);
    });
  }
  const roll = new Map<string, number>();
  for (const [, arr] of bySection) arr.forEach((k, i) => roll.set(k.id, i + 1));

  const guardianRows: Prisma.GuardianCreateManyInput[] = [];
  const guardianUserRows: Prisma.UserCreateManyInput[] = [];
  const familyRows: Prisma.FamilyCreateManyInput[] = [];
  const famGuardianRows: Prisma.FamilyGuardianCreateManyInput[] = [];
  const famStudentRows: Prisma.FamilyStudentCreateManyInput[] = [];
  const gsRows: Prisma.GuardianStudentCreateManyInput[] = [];
  const studentRows: Prisma.StudentCreateManyInput[] = [];
  let guardianAccounts = 0;
  // ~10 students admitted in the last four weeks (dashboard "new admissions").
  const newAdmits = new Set(kids.filter((k) => !famOfKidIsExisting(k) && ['KG', 'Nursery', 'Class 1', 'Class 3', 'Class 6'].includes(k.cls.name) && chance(0.1)).map((k) => k.id));
  function famOfKidIsExisting(k: Kid) {
    return !!fams[k.famIdx]?.existing;
  }
  for (const f of fams) {
    const area = pick(AREAS);
    const address = `House ${ri(1, 120)}, Road ${ri(1, 18)}, ${area}, Dhaka`;
    if (!f.existing) {
      const motherIsGuardian = chance(0.3);
      const gFirst = motherIsGuardian ? f.motherFirst : f.fatherFirst;
      const gLast = motherIsGuardian ? (f.hindu ? f.last : pick(['Begum', 'Khatun', 'Akter', f.last])) : f.last;
      // Give ~1 in 12 families a portal login (used by TrxID submissions).
      let userId: string | undefined;
      if (guardianAccounts < 14 && f.idx % 12 === 5) {
        guardianAccounts++;
        userId = `${P}u_g_${pad(f.idx + 1, 4)}`;
        guardianUserRows.push({ id: userId, institutionId: I, email: `${gFirst.split(' ').pop()!.toLowerCase()}.${gLast.toLowerCase()}${f.idx + 1}@gmail.com`, passwordHash, role: 'GUARDIAN', firstName: gFirst, lastName: gLast, phone: canonical(f.phone), emailVerifiedAt: new Date() });
        f.guardianUserId = userId;
      }
      guardianRows.push({ id: f.guardianId, institutionId: I, userId, relationship: motherIsGuardian ? 'MOTHER' : 'FATHER', occupation: motherIsGuardian ? pick(['Homemaker', 'Teacher', 'Banker', 'Doctor', 'Private Service']) : pick(OCCUPATIONS), firstName: gFirst, lastName: gLast, phone: f.phone, email: userId ? guardianUserRows[guardianUserRows.length - 1].email : null, gender: motherIsGuardian ? 'FEMALE' : 'MALE', nidNumber: String(ri(1000000000, 9999999999)) });
      if (f.kids.length > 1 || f.idx % 3 === 0) {
        const famId = `${P}f_${pad(f.idx + 1, 4)}`;
        familyRows.push({ id: famId, institutionId: I, name: `${f.last} family`, primaryGuardianId: f.guardianId, source: 'MANUAL', createdById: admin.id });
        famGuardianRows.push({ id: `${P}fg_${pad(f.idx + 1, 4)}`, institutionId: I, familyId: famId, guardianId: f.guardianId });
        f.kids.forEach((k) => famStudentRows.push({ id: `${P}fs_${k.id.slice(5)}`, institutionId: I, familyId: famId, studentId: k.id }));
      }
    }
    f.kids.forEach((k, i) => {
      const cls = classByName.get(k.cls.name)!;
      const dept = ['Class 9', 'Class 10'].includes(k.cls.name) ? weighted([['Science', 45], ['Commerce', 30], ['Arts', 25]]) : null;
      studentRows.push({
        id: k.id,
        institutionId: I,
        branchId: branch.id,
        classId: cls.id,
        sectionId: kidSection.get(k.id)!,
        academicYearId: year.id,
        studentId: `DCS-${k.cls.birthYear + 5 >= 2026 ? 2026 : ri(Math.max(2016, k.cls.birthYear + 5), 2026)}-${pad(Number(k.id.slice(5)) + 2000, 4)}`,
        rollNumber: String(roll.get(k.id)),
        firstName: k.first,
        lastName: k.last,
        gender: k.gender.toUpperCase(),
        dateOfBirth: d(k.cls.birthYear, ri(1, 12), ri(1, 28)),
        bloodGroup: pick(BLOOD),
        religion: k.religion,
        department: dept,
        phone: f.phone,
        address,
        permanentAddress: `${pick(['Cumilla', 'Barishal', 'Mymensingh', 'Rangpur', 'Noakhali', 'Bogura', 'Faridpur', 'Sylhet', 'Chattogram', 'Jashore'])}, Bangladesh`,
        admissionDate: newAdmits.has(k.id) ? officeTime(addDays(TODAY, -ri(0, 28))) : d(Math.max(2016, Math.min(2026, k.cls.birthYear + 5 + ri(0, 2))), 1, ri(2, 15)),
        emergencyContactName: `${f.motherFirst} ${f.hindu ? f.last : 'Begum'}`,
        emergencyContactPhone: phone(),
        emergencyContactRelation: 'Mother',
        status: 'ACTIVE',
      });
      gsRows.push({ guardianId: f.guardianId, studentId: k.id, isPrimary: true, relationship: f.existing ? existingGuardians[f.idx].relationship : guardianRows.find((g) => g.id === f.guardianId)?.relationship ?? 'FATHER' });
      void i;
    });
  }
  await prisma.user.createMany({ data: guardianUserRows });
  await prisma.guardian.createMany({ data: guardianRows });
  await chunked(studentRows, (b) => prisma.student.createMany({ data: b }));
  await prisma.guardianStudent.createMany({ data: gsRows, skipDuplicates: true });
  await prisma.family.createMany({ data: familyRows });
  await prisma.familyGuardian.createMany({ data: famGuardianRows });
  await prisma.familyStudent.createMany({ data: famStudentRows });
  await prisma.staffProfile.createMany({ data: staffProfileRows });

  // Class teachers for sections that have none.
  let tIdx = 0;
  const sectionsInUse = [...bySection.keys()];
  for (const secId of sectionsInUse) {
    const sec = classes.flatMap((c) => c.sections).find((x) => x.id === secId)!;
    if (!sec.classTeacherId) {
      await prisma.section.update({ where: { id: secId }, data: { classTeacherId: allTeacherIds[tIdx++ % allTeacherIds.length] } });
    }
  }

  // Demo guardian logins 1–3 (linked to showcase children) must be able to sign in.
  await prisma.user.updateMany({ where: { id: { in: existingGuardians.map((g) => g.userId!).filter(Boolean) }, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });

  // The original demo students store "Male"/"Female"; the app expects upper case.
  await prisma.student.updateMany({ where: { institutionId: I, gender: 'Male' }, data: { gender: 'MALE' } });
  await prisma.student.updateMany({ where: { institutionId: I, gender: 'Female' }, data: { gender: 'FEMALE' } });

  // Weekly class timetable (Sat–Thu, 6 periods) for Class 1–10 sections in use.
  {
    const teachersAll = await prisma.teacher.findMany({ where: { user: { institutionId: I } }, select: { id: true, subjectExpertise: true } });
    const nonHifz = teachersAll.filter((t) => !/qur'an/i.test(t.subjectExpertise ?? ''));
    const poolFor = (subject: string) => {
      const key = subject.toLowerCase();
      const match = (re: RegExp) => nonHifz.filter((t) => re.test((t.subjectExpertise ?? '').toLowerCase()));
      if (key.includes('bangla')) return match(/bangla/);
      if (key.includes('english')) return match(/english/);
      if (key.includes('math')) return match(/math/);
      if (/science|physics|chemistry|biology/.test(key)) return match(/science|physics|chemistry|biology/);
      if (key.includes('information')) return match(/ict/);
      if (key.includes('religious')) return match(/religious/);
      if (/accounting|finance|business/.test(key)) return match(/accounting/);
      if (/global|history|geography|civics|economics/.test(key)) return match(/global|history|geography/);
      if (key.includes('physical')) return match(/physical/);
      return match(/primary/);
    };
    const DAYS = ['SATURDAY', 'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY'];
    const PERIODS = [['08:00', '08:45'], ['08:45', '09:30'], ['09:30', '10:15'], ['10:45', '11:30'], ['11:30', '12:15'], ['12:15', '13:00']];
    const SUBJ: Record<string, string[]> = {
      primary: ['Bangla', 'English', 'Mathematics', 'Bangladesh and Global Studies', 'Religious & Moral Education', 'Physical Education'],
      junior: ['Bangla', 'English', 'Mathematics', 'Science', 'Bangladesh and Global Studies', 'Information and Communication Technology', 'Religious & Moral Education'],
      ssc: ['Bangla', 'English', 'Mathematics', 'Physics', 'Chemistry', 'Accounting', 'History', 'Information and Communication Technology', 'Religious & Moral Education'],
    };
    const busy = new Set<string>();
    const existingSlots = await prisma.timetableSlot.findMany({ where: { institutionId: I }, select: { className: true, sectionName: true } });
    const ttSlots: Prisma.TimetableSlotCreateManyInput[] = [];
    const secIds = [...bySection.keys()];
    for (const secId of secIds) {
      const cls = classes.find((c) => c.sections.some((x) => x.id === secId))!;
      const sec = cls.sections.find((x) => x.id === secId)!;
      const lvl = CLASS_PLAN.findIndex((c) => c.name === cls.name);
      if (lvl < 3) continue; // pre-primary: no subject timetable
      if (existingSlots.some((x) => x.className === cls.name && x.sectionName === sec.name)) continue;
      const subjects = lvl >= 11 ? SUBJ.ssc : lvl >= 8 ? SUBJ.junior : SUBJ.primary;
      DAYS.forEach((day, di) => {
        PERIODS.forEach(([st, en], pi) => {
          const subject = subjects[(di * PERIODS.length + pi + lvl) % subjects.length];
          const pool = [...poolFor(subject), ...nonHifz];
          const teacher = pool.find((t) => !busy.has(`${day}|${pi}|${t.id}`));
          if (teacher) busy.add(`${day}|${pi}|${teacher.id}`);
          ttSlots.push({ id: `${P}slot_${secId}_${di}${pi}`, institutionId: I, branchId: branch.id, dayOfWeek: day, startTime: st, endTime: en, className: cls.name, sectionName: sec.name, subject, roomNumber: `${100 + lvl * 10 + sec.name.charCodeAt(0) - 64}`, teacherId: teacher?.id ?? null });
        });
      });
    }
    await chunked(ttSlots, (b) => prisma.timetableSlot.createMany({ data: b }));
  }

  // All active students (showcase + the original demo ones).
  const allStudents = await prisma.student.findMany({ where: { institutionId: I, status: 'ACTIVE', deletedAt: null }, include: { class: true } });
  const payerOf = new Map(kids.map((k) => [k.id, k.payer]));

  // ── 3. Fees: ClassFee + monthly invoices Jul–Dec ────────────────────────
  const feeByClass = new Map(CLASS_PLAN.map((c) => [c.name, c.fee]));
  const existingClassFees = await prisma.classFee.findMany({ where: { institutionId: I, feeCategoryId: tuitionCat.id } });
  const cfRows: Prisma.ClassFeeCreateManyInput[] = [];
  for (const c of CLASS_PLAN) {
    const cls = classByName.get(c.name)!;
    if (!existingClassFees.some((x) => x.classId === cls.id)) cfRows.push({ id: `${P}cf_${cls.id}`, institutionId: I, classId: cls.id, feeCategoryId: tuitionCat.id, amount: c.fee });
  }
  await prisma.classFee.createMany({ data: cfRows });

  const invRows: Prisma.InvoiceCreateManyInput[] = [];
  const itemRows: Prisma.InvoiceItemCreateManyInput[] = [];
  const periodRows: Prisma.InvoicePeriodCreateManyInput[] = [];
  const payRows: Prisma.PaymentCreateManyInput[] = [];
  type InvMeta = { id: string; studentId: string; month: string; total: number; paid: number; status: string; due: Date };
  const invMeta: InvMeta[] = [];
  let invCounter = 700000;
  let rcpCounter = 500000;
  const tag = SLUG.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10);
  const recorders = [admin.id, accountantId, accountantId, accountantId];
  const sortedStudents = [...allStudents].sort((a, b) => a.id.localeCompare(b.id));
  for (const st of sortedStudents) {
    const fee = feeByClass.get(st.class?.name ?? '') ?? 2500;
    const payer = payerOf.get(st.id) ?? 'good';
    const lateFrom = payer === 'late' ? ri(2, 4) : 99; // months from the end left unpaid
    for (let mi = 0; mi < FEE_MONTHS.length; mi++) {
      const month = FEE_MONTHS[mi];
      const [yy, mm] = month.split('-').map(Number);
      const due = d(yy, mm, 10);
      const issued = d(yy, mm, 1, 3);
      if (issued > TODAY) continue;
      if (st.admissionDate > d(yy, mm + 1, 1)) continue; // not yet admitted that month
      const id = `${P}inv_${st.id.replace(/[^a-zA-Z0-9]/g, '')}_${month.replace('-', '')}`;
      const isOverdueMonth = due < TODAY;
      let paid = 0;
      const remainingMonths = FEE_MONTHS.length - mi;
      if (!isOverdueMonth) {
        // Current month: early payers already paid.
        paid = chance(payer === 'good' ? 0.42 : 0.15) ? (chance(0.08) ? Math.round((fee * 0.5) / 50) * 50 : fee) : 0;
      } else if (payer === 'good') {
        paid = chance(0.95) ? fee : Math.round((fee * ri(40, 70)) / 100 / 50) * 50;
      } else if (payer === 'mixed') {
        paid = weighted([[fee, 52], [Math.round((fee * ri(40, 70)) / 100 / 50) * 50, 32], [0, 16]]);
      } else {
        paid = remainingMonths <= lateFrom ? (chance(0.4) ? Math.round((fee * 0.5) / 50) * 50 : 0) : fee;
      }
      const dueAmt = fee - paid;
      const status = dueAmt <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : isOverdueMonth ? 'OVERDUE' : 'UNPAID';
      invCounter++;
      invRows.push({ id, institutionId: I, studentId: st.id, invoiceNo: `INV-${tag}-2026-${pad(invCounter, 6)}`, totalAmount: fee, paidAmount: paid, dueAmount: dueAmt, dueDate: due, status, notes: `Tuition fee — ${MONTH_NAME[pad(mm, 2)]} ${yy}`, createdAt: issued, updatedAt: issued });
      itemRows.push({ id: `${id}_i1`, invoiceId: id, feeCategoryId: tuitionCat.id, description: `Monthly Tuition Fee — ${MONTH_NAME[pad(mm, 2)]} ${yy}`, amount: fee, discount: 0, netAmount: fee });
      periodRows.push({ id: `${id}_p`, institutionId: I, invoiceId: id, studentId: st.id, period: month, kind: 'MONTHLY', activeKey: `${st.id}|${month}|MONTHLY`, source: 'AUTO', createdAt: issued });
      invMeta.push({ id, studentId: st.id, month, total: fee, paid, status, due });
      if (paid > 0) {
        const lastDay = Math.min(new Date(Date.UTC(yy, mm, 0)).getUTCDate(), mm === TODAY.getUTCMonth() + 1 && yy === TODAY.getUTCFullYear() ? TODAY.getUTCDate() : 31);
        const day = payer === 'good' ? ri(1, Math.min(10, lastDay)) : ri(3, lastDay);
        const paidAt = officeTime(d(yy, mm, Math.max(1, Math.min(day, lastDay))));
        const method = weighted([['CASH', 55], ['BKASH', 30], ['NAGAD', 15]]);
        rcpCounter++;
        const senderNo = phone();
        const ref = method === 'BKASH' ? trx(10) : method === 'NAGAD' ? trx(8) : null;
        payRows.push({ id: `${P}pay_${id.slice(7)}`, invoiceId: id, amount: paid, method, transactionRef: ref, paidAt, recordedBy: pick(recorders), status: 'COMPLETED', receiptNo: `RCP-${tag}-2026-${pad(rcpCounter, 6)}`, notes: method === 'CASH' ? 'Paid at the school counter' : `${method === 'BKASH' ? 'bKash' : 'Nagad'} payment from ${senderNo}` });
      }
    }
  }
  await chunked(invRows, (b) => prisma.invoice.createMany({ data: b }));
  await chunked(itemRows, (b) => prisma.invoiceItem.createMany({ data: b }));
  await chunked(periodRows, (b) => prisma.invoicePeriod.createMany({ data: b }));
  await chunked(payRows, (b) => prisma.payment.createMany({ data: b }));

  // ── 4. P1b manual pay settings + TrxID submissions ──────────────────────
  await prisma.feeManualPaySettings.upsert({
    where: { institutionId: I },
    update: { enabled: true, bkashNumber: '01711000000', nagadNumber: '01811000000' },
    create: {
      institutionId: I,
      enabled: true,
      bkashNumber: '01711000000',
      nagadNumber: '01811000000',
      instructions: '১. bKash/Nagad অ্যাপ থেকে উপরের নম্বরে "Send Money" করুন।\n২. রেফারেন্সে শিক্ষার্থীর আইডি লিখুন।\n৩. পেমেন্টের পর TrxID এখানে জমা দিন। স্কুল অফিস যাচাই করে ২৪ ঘণ্টার মধ্যে রসিদ দেবে।',
    },
  });
  const famOfStudent = new Map<string, Fam>();
  fams.forEach((f) => f.kids.forEach((k) => famOfStudent.set(k.id, f)));
  const subRows: Prisma.StudentFeeSubmissionCreateManyInput[] = [];
  const usedSubInvoice = new Set<string>();
  const loginFams = fams.filter((f) => f.guardianUserId);
  const openInv = (f: Fam) => invMeta.filter((m) => f.kids.some((k) => k.id === m.studentId) && m.paid === 0 && !usedSubInvoice.has(m.id)).sort((a, b) => b.month.localeCompare(a.month));
  let subN = 0;
  const addSub = (f: Fam, inv: InvMeta, status: 'PENDING' | 'REJECTED', provider: 'BKASH' | 'NAGAD') => {
    usedSubInvoice.add(inv.id);
    subN++;
    const t = provider === 'BKASH' ? trx(10) : trx(8);
    const paidAt = officeTime(addDays(TODAY, -ri(0, 2)));
    subRows.push({
      id: `${P}sub_${pad(subN, 2)}`,
      institutionId: I,
      invoiceId: inv.id,
      studentId: inv.studentId,
      provider,
      senderNumber: f.phone,
      trxId: t,
      trxKey: status === 'REJECTED' ? null : t,
      amount: inv.total,
      paidAt,
      note: status === 'PENDING' ? pick(['ডিসেম্বর মাসের বেতন', 'Paid via bKash app', 'নভেম্বর ও ডিসেম্বরের ফি', null]) : null,
      status,
      rejectReason: status === 'REJECTED' ? 'TrxID not found in the school bKash statement for this date. Please check and submit again.' : null,
      submittedById: f.guardianUserId!,
      reviewedById: status === 'REJECTED' ? accountantId : null,
      reviewedAt: status === 'REJECTED' ? officeTime(TODAY) : null,
      createdAt: new Date(paidAt.getTime() + 20 * 60000),
    });
  };
  for (const f of [...loginFams]) {
    if (subRows.filter((r) => r.status === 'PENDING').length >= 7) break;
    const inv = openInv(f)[0];
    if (inv) addSub(f, inv, 'PENDING', chance(0.65) ? 'BKASH' : 'NAGAD');
  }
  {
    const f = loginFams.find((x) => openInv(x).length > 0);
    if (f) addSub(f, openInv(f)[0], 'REJECTED', 'BKASH');
  }
  // 3 APPROVED: recent bKash/Nagad payments of login families, linked to their Payment.
  const approvedCandidates = payRows.filter((p) => (p.method === 'BKASH' || p.method === 'NAGAD') && loginFams.some((f) => f.kids.some((k) => p.invoiceId.includes(k.id.replace(/[^a-zA-Z0-9]/g, ''))))).sort((a, b) => +new Date(b.paidAt as Date) - +new Date(a.paidAt as Date));
  for (const p of approvedCandidates.slice(0, 3)) {
    const meta = invMeta.find((m) => m.id === p.invoiceId)!;
    const f = famOfStudent.get(meta.studentId)!;
    subN++;
    await prisma.payment.update({ where: { id: p.id }, data: { notes: `${p.method === 'BKASH' ? 'bKash' : 'Nagad'} Send Money — TrxID ${p.transactionRef}, from ${f.phone}`, recordedBy: accountantId } });
    subRows.push({ id: `${P}sub_${pad(subN, 2)}`, institutionId: I, invoiceId: p.invoiceId, studentId: meta.studentId, provider: p.method as 'BKASH' | 'NAGAD', senderNumber: f.phone, trxId: p.transactionRef!, trxKey: p.transactionRef!, amount: p.amount, paidAt: p.paidAt as Date, status: 'APPROVED', submittedById: f.guardianUserId!, reviewedById: accountantId, reviewedAt: new Date((p.paidAt as Date).getTime() + 3 * 3600000), paymentId: p.id, createdAt: new Date((p.paidAt as Date).getTime() + 15 * 60000) });
  }
  await prisma.studentFeeSubmission.createMany({ data: subRows });

  // ── 5. Attendance (students + staff) ────────────────────────────────────
  const days = lastSchoolDays(30);
  const attRows: Prisma.AttendanceCreateManyInput[] = [];
  const weakAttendance = new Set(sortedStudents.filter(() => chance(0.05)).map((x) => x.id));
  for (const st of sortedStudents) {
    const pAbsent = weakAttendance.has(st.id) ? 0.22 : 0.035;
    const pLate = weakAttendance.has(st.id) ? 0.1 : 0.04;
    days.forEach((day, di) => {
      const r = rand();
      const status = r < pAbsent ? 'ABSENT' : r < pAbsent + pLate ? 'LATE' : r < pAbsent + pLate + 0.005 ? 'HALF_DAY' : 'PRESENT';
      attRows.push({ id: `${P}att_${st.id.replace(/[^a-zA-Z0-9]/g, '')}_${di}`, institutionId: I, studentId: st.id, date: day, status, notes: status === 'ABSENT' && chance(0.3) ? pick(['Fever', 'Family programme', 'Guardian called — sick']) : null, createdAt: new Date(day.getTime() + 3 * 3600000) });
    });
  }
  await chunked(attRows, (b) => prisma.attendance.createMany({ data: b, skipDuplicates: true }), 2000);

  const staffAllUsers = [...existingTeachers.map((t) => t.userId), ...staffUsers.map((x) => x.id)];
  const saRows: Prisma.StaffAttendanceCreateManyInput[] = [];
  staffAllUsers.forEach((uid, ui) => {
    days.forEach((day, di) => {
      const r = rand();
      const status = r < 0.025 ? 'LEAVE' : r < 0.04 ? 'ABSENT' : r < 0.1 ? 'LATE' : 'PRESENT';
      const checkIn = status === 'PRESENT' ? new Date(day.getTime() + (1 * 60 + ri(35, 58)) * 60000) : status === 'LATE' ? new Date(day.getTime() + (2 * 60 + ri(5, 40)) * 60000) : null;
      saRows.push({ id: `${P}sa_${ui}_${di}`, institutionId: I, staffUserId: uid, date: day, status, checkIn, checkOut: checkIn ? new Date(day.getTime() + (8 * 60 + ri(0, 50)) * 60000) : null, markedByUserId: officerId, note: status === 'LEAVE' ? 'Casual leave' : null });
    });
  });
  await chunked(saRows, (b) => prisma.staffAttendance.createMany({ data: b, skipDuplicates: true }));

  // ── 6. Exam: Annual Examination 2026 (Class 6–10), grading scale ─────────
  const hasDefaultScale = await prisma.gradingScale.findFirst({ where: { institutionId: I, isDefault: true } });
  if (!hasDefaultScale) {
    const gsId = `${P}grade_scale`;
    await prisma.gradingScale.create({ data: { id: gsId, institutionId: I, name: 'Bangladesh GPA (SSC/JSC)', isDefault: true } });
    await prisma.gradeBand.createMany({
      data: [
        ['A+', 80, 100, 5, 'Excellent'], ['A', 70, 79.99, 4, 'Very Good'], ['A-', 60, 69.99, 3.5, 'Good'], ['B', 50, 59.99, 3, 'Satisfactory'],
        ['C', 40, 49.99, 2, 'Average'], ['D', 33, 39.99, 1, 'Pass'], ['F', 0, 32.99, 0, 'Fail'],
      ].map(([grade, mn, mx, gp, remark], i) => ({ id: `${gsId}_${i}`, gradingScaleId: gsId, grade: grade as string, minPercent: mn as number, maxPercent: mx as number, gradePoint: gp as number, remark: remark as string })),
    });
  }
  const gradeOf = (pct: number) => (pct >= 80 ? 'A+' : pct >= 70 ? 'A' : pct >= 60 ? 'A-' : pct >= 50 ? 'B' : pct >= 40 ? 'C' : pct >= 33 ? 'D' : 'F');

  type Paper = { label: string; subject: string; paper: 'NONE' | 'FIRST' | 'SECOND'; group: 'NONE' | 'SCIENCE' | 'COMMERCE' | 'ARTS' };
  const JUNIOR: Paper[] = ['Bangla', 'English', 'Mathematics', 'Science', 'Bangladesh and Global Studies', 'Information and Communication Technology', 'Religious & Moral Education'].map((n) => ({ label: n, subject: n, paper: 'NONE', group: 'NONE' }));
  const SSC_COMMON: Paper[] = [
    { label: 'Bangla 1st Paper', subject: 'Bangla', paper: 'FIRST', group: 'NONE' },
    { label: 'Bangla 2nd Paper', subject: 'Bangla', paper: 'SECOND', group: 'NONE' },
    { label: 'English 1st Paper', subject: 'English', paper: 'FIRST', group: 'NONE' },
    { label: 'English 2nd Paper', subject: 'English', paper: 'SECOND', group: 'NONE' },
    { label: 'Mathematics', subject: 'Mathematics', paper: 'NONE', group: 'NONE' },
    { label: 'Information and Communication Technology', subject: 'Information and Communication Technology', paper: 'NONE', group: 'NONE' },
    { label: 'Religious & Moral Education', subject: 'Religious & Moral Education', paper: 'NONE', group: 'NONE' },
  ];
  const SSC_GROUP: Record<string, Paper[]> = {
    Science: ['Physics', 'Chemistry', 'Biology', 'Higher Mathematics'].map((n) => ({ label: n, subject: n, paper: 'NONE' as const, group: 'SCIENCE' as const })),
    Commerce: ['Accounting', 'Finance & Banking', 'Business Entrepreneurship', 'General Science'].map((n) => ({ label: n, subject: n, paper: 'NONE' as const, group: 'COMMERCE' as const })),
    Arts: ['History', 'Geography', 'Economics', 'Civics'].map((n) => ({ label: n, subject: n, paper: 'NONE' as const, group: 'ARTS' as const })),
  };
  // Subjects + offerings (reference data — upserted, never deleted).
  const subjectId = new Map<string, string>();
  const allPapers = [...JUNIOR, ...SSC_COMMON, ...Object.values(SSC_GROUP).flat()];
  for (const p of allPapers) {
    if (subjectId.has(p.subject)) continue;
    const sub = await prisma.subject.upsert({ where: { institutionId_name: { institutionId: I, name: p.subject } }, update: {}, create: { institutionId: I, name: p.subject } });
    subjectId.set(p.subject, sub.id);
  }
  const papersFor = (cls: string): Paper[] => (['Class 9', 'Class 10'].includes(cls) ? [...SSC_COMMON, ...Object.values(SSC_GROUP).flat()] : JUNIOR);
  const EXAM_CLASSES = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  for (const cn of EXAM_CLASSES) {
    const list = papersFor(cn);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      await prisma.subjectOffering.upsert({
        where: { institutionId_className_group_subjectId_paper: { institutionId: I, className: cn, group: p.group, subjectId: subjectId.get(p.subject)!, paper: p.paper } },
        update: {},
        create: { institutionId: I, className: cn, group: p.group, subjectId: subjectId.get(p.subject)!, paper: p.paper, defaultMaxMarks: 100, displayOrder: i },
      });
    }
  }
  const examId = `${P}exam_annual_2026`;
  await prisma.exam.create({ data: { id: examId, institutionId: I, name: 'Annual Examination 2026', description: 'Final examination of the 2026 session (Class 6–10). Results published 30 November 2026.', startDate: d(2026, 11, 8), endDate: d(2026, 11, 22), isActive: true, isPublished: true, academicYearId: year.id, createdAt: d(2026, 10, 15) } });
  await prisma.examClass.createMany({ data: EXAM_CLASSES.map((cn) => ({ id: `${P}ec_${classByName.get(cn)!.id}`, examId, classId: classByName.get(cn)!.id })) });
  const ttRows: Prisma.ExamTimetableCreateManyInput[] = [];
  for (const cn of EXAM_CLASSES) {
    const cls = classByName.get(cn)!;
    let day = d(2026, 11, 8);
    papersFor(cn).forEach((p) => {
      while (day.getUTCDay() === 5) day = addDays(day, 1);
      ttRows.push({ id: `${P}tt_${cls.id}_${subjectId.get(p.subject)}_${p.paper}`.slice(0, 120), institutionId: I, examId, classId: cls.id, subjectId: subjectId.get(p.subject)!, totalMarks: 100, passingMarks: 33, date: day, startTime: '10:00', endTime: '13:00' });
      if (p.group === 'NONE' || p.group === 'ARTS') day = addDays(day, 1);
    });
  }
  // A subject can appear once per exam+class: de-duplicate (Bangla 1st/2nd share a subject).
  const ttSeen = new Set<string>();
  const ttUnique = ttRows.filter((r) => {
    const k = `${r.classId}|${r.subjectId}`;
    if (ttSeen.has(k)) return false;
    ttSeen.add(k);
    return true;
  });
  await prisma.examTimetable.createMany({ data: ttUnique });

  const resRows: Prisma.ExamResultCreateManyInput[] = [];
  const ability = new Map<string, number>();
  for (const st of sortedStudents) {
    const cn = st.class?.name ?? '';
    if (!EXAM_CLASSES.includes(cn)) continue;
    const base = Math.max(30, Math.min(95, gauss(weakAttendance.has(st.id) ? 52 : 68, 12)));
    ability.set(st.id, base);
    const group = st.department && SSC_GROUP[st.department] ? st.department : 'Science';
    const papers = ['Class 9', 'Class 10'].includes(cn) ? [...SSC_COMMON, ...SSC_GROUP[group]] : JUNIOR;
    for (const p of papers) {
      const subjBias = p.subject === 'Mathematics' || p.subject === 'Higher Mathematics' ? -4 : p.subject.startsWith('English') ? -2 : p.subject.startsWith('Religious') ? 6 : 0;
      const marks = Math.round(Math.max(14, Math.min(99, gauss(base + subjBias, 8))));
      const grade = gradeOf(marks);
      resRows.push({ id: `${P}res_${st.id.replace(/[^a-zA-Z0-9]/g, '')}_${resRows.length}`, institutionId: I, examId, studentId: st.id, subject: p.label, marksObtained: marks, maxMarks: 100, grade, remarks: grade === 'A+' ? 'Excellent' : grade === 'F' ? 'Needs improvement' : null, createdAt: d(2026, 11, 28) });
    }
  }
  await chunked(resRows, (b) => prisma.examResult.createMany({ data: b }));

  // ── 7. Hifz: settings, 3 halaqas, 45 students, 3 weeks of entries ───────
  await prisma.hifzSettings.upsert({ where: { institutionId: I }, update: {}, create: { institutionId: I, config: HIFZ_DEFAULT_CONFIG as unknown as Prisma.InputJsonValue } });
  const HALAQAS = [
    { name: 'Halaqa Abu Bakr (Boys, Fajr batch)', nameBn: 'হালাকা আবু বকর (ছেলে, ফজর ব্যাচ)', note: 'Sat–Thu 6:00–7:30 AM, Masjid hall', gender: 'Male' as const },
    { name: 'Halaqa Umar (Boys, after Asr)', nameBn: 'হালাকা উমর (ছেলে, আসরের পর)', note: 'Sat–Thu 4:30–6:00 PM, Room 204', gender: 'Male' as const },
    { name: 'Halaqa Aisha (Girls)', nameBn: 'হালাকা আয়েশা (মেয়ে)', note: 'Sat–Thu 3:00–4:30 PM, Room 108', gender: 'Female' as const },
  ];
  // guardian1's children are always in a halaqa so /hifz/mine has data for that login.
  const hifzPool = [...fams[0].kids, ...shuffle(kids.filter((k) => !fams[0].kids.includes(k) && ['Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7'].includes(k.cls.name)))];
  const halaqaStudents: Kid[][] = [[], [], []];
  for (const k of hifzPool) {
    const hi = k.gender === 'Female' ? 2 : halaqaStudents[0].length <= halaqaStudents[1].length ? 0 : 1;
    if (halaqaStudents[hi].length < 15) halaqaStudents[hi].push(k);
    if (halaqaStudents.every((h) => h.length >= 15)) break;
  }
  await prisma.hifzHalaqa.createMany({
    data: HALAQAS.map((h, i) => ({ id: `${P}hq_${i + 1}`, institutionId: I, branchId: branch.id, name: h.name, nameBn: h.nameBn, teacherId: hifzTeachers[i].id, scheduleNote: h.note, createdAt: d(2026, 1, 10) })),
  });
  // Flatten the Qur'an to a global ayah index for realistic sabaq ranges.
  const surahStart: number[] = [];
  let acc = 0;
  for (const su of SURAHS) {
    surahStart.push(acc);
    acc += su.ayahCount;
  }
  const toGlobal = (surah: number, ayah: number) => surahStart[surah - 1] + ayah - 1;
  const fromGlobal = (g: number) => {
    let si = 0;
    while (si + 1 < surahStart.length && surahStart[si + 1] <= g) si++;
    return { surah: si + 1, ayah: g - surahStart[si] + 1 };
  };
  const juzStart = (j: number) => toGlobal(JUZ_STARTS[j - 1].surah, JUZ_STARTS[j - 1].ayah);
  const juzEnd = (j: number) => (j === 30 ? acc - 1 : juzStart(j + 1) - 1);

  const enrollRows: Prisma.HifzEnrollmentCreateManyInput[] = [];
  const paraRows: Prisma.HifzParaProgressCreateManyInput[] = [];
  const entryRows: Prisma.HifzEntryCreateManyInput[] = [];
  const hifzDays = lastSchoolDays(18); // ≈ 3 weeks
  let hifzStudentsCount = 0;
  halaqaStudents.forEach((list, hi) => {
    const teacher = hifzTeachers[hi].id;
    list.forEach((k) => {
      hifzStudentsCount++;
      enrollRows.push({ id: `${P}he_${k.id.slice(5)}`, institutionId: I, halaqaId: `${P}hq_${hi + 1}`, studentId: k.id, startDate: d(ri(2023, 2026), ri(1, 3), ri(1, 28)), direction: 'BACKWARD', status: 'ACTIVE' });
      const done = weighted([[1, 8], [2, 10], [3, 10], [4, 8], [5, 7], [6, 5], [8, 4], [10, 3], [13, 2], [17, 1], [22, 1]]);
      // BACKWARD: para 30, 29, … are completed; current = 30 - done.
      for (let q = 0; q < done; q++) {
        const para = 30 - q;
        const tested = q < done - 1 && chance(0.55);
        const compAt = addDays(TODAY, -((done - q) * ri(25, 45)));
        paraRows.push({ id: `${P}hp_${k.id.slice(5)}_${para}`, institutionId: I, studentId: k.id, para, status: tested ? 'TESTED' : 'MEMORIZED', completedAt: compAt, testScore: tested ? ri(72, 98) : null, testedById: tested ? teacher : null, testedAt: tested ? addDays(compAt, ri(3, 12)) : null, note: tested ? pick(['Good tajweed', 'Minor mistakes in Surah transitions', 'Mumtaz — strong revision', 'Needs more manzil practice']) : null });
      }
      const current = 30 - done;
      paraRows.push({ id: `${P}hp_${k.id.slice(5)}_${current}`, institutionId: I, studentId: k.id, para: current, status: 'IN_PROGRESS' });
      // Sabaq position inside the current para.
      const span = juzEnd(current) - juzStart(current);
      let pos = juzStart(current) + Math.floor(span * (0.1 + rand() * 0.4));
      const strong = chance(0.6);
      hifzDays.forEach((day) => {
        const absent = chance(0.05);
        const notReady = !absent && chance(strong ? 0.04 : 0.12);
        const grade = weighted(strong ? [['MUMTAZ', 35], ['JAYYID_JIDDAN', 40], ['JAYYID', 20], ['MAQBUL', 5]] : [['JAYYID_JIDDAN', 20], ['JAYYID', 40], ['MAQBUL', 30], ['REPEAT', 10]]);
        const status = absent ? 'ABSENT' : notReady ? 'NOT_READY' : 'DONE';
        const n = ri(3, 9);
        const from = fromGlobal(pos);
        const to = fromGlobal(Math.min(pos + n - 1, juzEnd(current)));
        const keyDay = day.toISOString().slice(0, 10).replace(/-/g, '');
        entryRows.push({ id: `${P}hx_${k.id.slice(5)}_${keyDay}_A`, institutionId: I, studentId: k.id, halaqaId: `${P}hq_${hi + 1}`, date: day, type: 'SABAQ', status, fromSurah: status === 'DONE' ? from.surah : null, fromAyah: status === 'DONE' ? from.ayah : null, toSurah: status === 'DONE' ? to.surah : null, toAyah: status === 'DONE' ? to.ayah : null, para: current, lines: status === 'DONE' ? ri(7, 15) : null, mistakes: status === 'DONE' ? ri(0, strong ? 2 : 5) : 0, hesitations: status === 'DONE' ? ri(0, 4) : 0, grade: status === 'DONE' ? grade : null, recordedById: teacher });
        if (status === 'DONE' && grade !== 'REPEAT') pos = Math.min(pos + n, juzEnd(current));
        if (!absent) {
          const sabqiPara = Math.min(30, current + 1);
          entryRows.push({ id: `${P}hx_${k.id.slice(5)}_${keyDay}_B`, institutionId: I, studentId: k.id, halaqaId: `${P}hq_${hi + 1}`, date: day, type: 'SABQI', status: 'DONE', para: sabqiPara, pages: pick([1, 1.5, 2, 2.5]), mistakes: ri(0, 3), hesitations: ri(0, 3), grade: weighted([['MUMTAZ', 25], ['JAYYID_JIDDAN', 40], ['JAYYID', 28], ['MAQBUL', 7]]), recordedById: teacher });
          if (done >= 2) {
            const manzilPara = 30 - ri(0, done - 1);
            entryRows.push({ id: `${P}hx_${k.id.slice(5)}_${keyDay}_C`, institutionId: I, studentId: k.id, halaqaId: `${P}hq_${hi + 1}`, date: day, type: 'MANZIL', status: 'DONE', para: manzilPara, pages: pick([2, 3, 4, 5]), mistakes: ri(0, 4), hesitations: ri(0, 4), grade: weighted([['MUMTAZ', 20], ['JAYYID_JIDDAN', 35], ['JAYYID', 35], ['MAQBUL', 10]]), recordedById: teacher });
          }
        }
      });
    });
  });
  await prisma.hifzEnrollment.createMany({ data: enrollRows });
  await prisma.hifzParaProgress.createMany({ data: paraRows });
  await chunked(entryRows, (b) => prisma.hifzEntry.createMany({ data: b }));

  // ── 8. Donations: funds, campaigns, donors, donations, disbursements ────
  await prisma.donationFund.createMany({
    data: [
      { id: `${P}fund_zakat`, institutionId: I, name: 'Zakat Fund', nameBn: 'যাকাত ফান্ড', type: 'ZAKAT', description: 'Zakat collected for tuition support of eligible (mustahiq) students.', goalAmount: 500000, showOnWebsite: true, createdAt: d(2026, 1, 5) },
      { id: `${P}fund_sadaqah`, institutionId: I, name: 'Sadaqah & Lillah Fund', nameBn: 'সদকা ও লিল্লাহ ফান্ড', type: 'SADAQAH', description: 'General charity for orphan students, books and winter clothes.', goalAmount: 300000, showOnWebsite: true, createdAt: d(2026, 1, 5) },
      { id: `${P}fund_building`, institutionId: I, name: 'New Mosque & Hifz Building', nameBn: 'নতুন মসজিদ ও হিফজ ভবন', type: 'BUILDING', description: 'Construction of a two-storey mosque and Hifz classroom building.', goalAmount: 2500000, showOnWebsite: true, createdAt: d(2026, 3, 1) },
    ],
  });
  await prisma.donationCampaign.createMany({
    data: [
      { id: `${P}camp_winter`, institutionId: I, fundId: `${P}fund_sadaqah`, title: 'Winter Clothes Drive 2026', titleBn: 'শীতবস্ত্র বিতরণ ২০২৬', description: 'Blankets and warm clothes for 300 families in Mirpur and Pallabi slums.', goalAmount: 150000, startDate: d(2026, 11, 1), endDate: d(2026, 12, 31), isPublic: true, createdAt: d(2026, 10, 28) },
      { id: `${P}camp_zakat`, institutionId: I, fundId: `${P}fund_zakat`, title: 'Sponsor a Student — Zakat 2026', titleBn: 'একজন শিক্ষার্থীর দায়িত্ব নিন — যাকাত ২০২৬', description: 'Full-year tuition for 40 students from low-income families.', goalAmount: 400000, startDate: d(2026, 3, 1), endDate: d(2026, 12, 31), isPublic: true, createdAt: d(2026, 2, 25) },
    ],
  });
  const donorRows: Prisma.DonorCreateManyInput[] = [];
  for (let i = 0; i < 20; i++) {
    const nm = i % 5 === 4 ? `${pick(['Alhaj', 'Engr.', 'Dr.'])} ${pick(FATHER_FIRST)} ${pick(SURNAME)}` : `${pick(FATHER_FIRST)} ${pick(SURNAME)}`;
    donorRows.push({ id: `${P}donor_${pad(i + 1, 2)}`, institutionId: I, name: nm, phone: phone(), address: `${pick(AREAS)}, Dhaka`, anonymous: i % 9 === 8, createdAt: d(2026, ri(1, 10), ri(1, 28)) });
  }
  await prisma.donor.createMany({ data: donorRows });
  const donationRows: Prisma.DonationCreateManyInput[] = [];
  for (let i = 0; i < 32; i++) {
    const donor = pick(donorRows);
    const fund = weighted([[`${P}fund_zakat`, 40], [`${P}fund_sadaqah`, 40], [`${P}fund_building`, 20]]);
    const campaignId = fund === `${P}fund_sadaqah` && chance(0.7) ? `${P}camp_winter` : fund === `${P}fund_zakat` && chance(0.8) ? `${P}camp_zakat` : null;
    const paidAt = campaignId === `${P}camp_winter` ? officeTime(addDays(TODAY, -ri(0, 30))) : officeTime(addDays(TODAY, -ri(0, 150)));
    const status = i === 31 ? 'PENDING' : 'PAID';
    const method = weighted([['CASH', 35], ['BKASH', 35], ['NAGAD', 12], ['BANK', 18]]) as 'CASH' | 'BKASH' | 'NAGAD' | 'BANK';
    const amount = fund === `${P}fund_building` ? pick([10000, 25000, 50000, 100000]) : pick([500, 1000, 1000, 2000, 2500, 5000, 5000, 10000, 15000, 20000]);
    donationRows.push({
      id: `${P}don_${pad(i + 1, 3)}`,
      institutionId: I,
      fundId: fund,
      campaignId,
      donorId: donor.id,
      reference: `DN-${ymd(paidAt).slice(2).replace(/-/g, '')}-${trx(8)}`,
      donorName: donor.name,
      donorPhone: donor.phone,
      anonymous: !!donor.anonymous,
      amount,
      method,
      status,
      receiptNo: status === 'PAID' ? `DON-2026-${pad(i + 1, 6)}` : null,
      paidAt: status === 'PAID' ? paidAt : null,
      note: method === 'BKASH' ? `bKash TrxID ${trx(10)}` : method === 'BANK' ? 'Islami Bank cheque deposit' : null,
      source: 'ADMIN',
      recordedById: accountantId,
      createdAt: paidAt,
    });
  }
  await prisma.donation.createMany({ data: donationRows });
  await prisma.donationDisbursement.createMany({
    data: [
      { id: `${P}disb_1`, institutionId: I, fundId: `${P}fund_zakat`, amount: 36000, paidTo: '12 mustahiq students (tuition waiver Jul–Dec)', purpose: 'Tuition support', date: d(2026, 9, 15), recordedById: accountantId },
      { id: `${P}disb_2`, institutionId: I, fundId: `${P}fund_sadaqah`, amount: 42000, paidTo: 'Winter blankets — 140 pcs (Mirpur Bazar)', purpose: 'Winter clothes drive', date: addDays(TODAY, -4), recordedById: accountantId },
    ],
  });

  // ── 9. Admissions CRM ────────────────────────────────────────────────────
  const stageId = (status: string) => `crmst_${crypto.createHash('md5').update(`${I}:${status}`).digest('hex')}`;
  const DEFAULT_STAGES = [
    { status: 'NEW', name: 'New', nameBn: 'নতুন', color: '#3b82f6', order: 1, isWon: false, isLost: false },
    { status: 'CONTACTED', name: 'Contacted', nameBn: 'যোগাযোগ হয়েছে', color: '#8b5cf6', order: 2, isWon: false, isLost: false },
    { status: 'VISITED', name: 'Visit scheduled', nameBn: 'পরিদর্শন নির্ধারিত', color: '#f59e0b', order: 3, isWon: false, isLost: false },
    { status: 'APPLIED', name: 'Applied', nameBn: 'আবেদন করেছে', color: '#0ea5e9', order: 4, isWon: false, isLost: false },
    { status: 'ENROLLED', name: 'Admitted', nameBn: 'ভর্তি হয়েছে', color: '#16a34a', order: 5, isWon: true, isLost: false },
    { status: 'LOST', name: 'Lost', nameBn: 'হারানো', color: '#dc2626', order: 6, isWon: false, isLost: true },
  ] as const;
  const stageCount = await prisma.crmStage.count({ where: { institutionId: I } });
  if (stageCount === 0) {
    await prisma.crmStage.createMany({ data: DEFAULT_STAGES.map((st) => ({ id: stageId(st.status), institutionId: I, ...st })), skipDuplicates: true });
  }
  const stages = await prisma.crmStage.findMany({ where: { institutionId: I } });
  const stageFor = (status: string) => stages.find((x) => x.status === status && !(status !== 'ENROLLED' && x.isWon) && !(status !== 'LOST' && x.isLost))?.id ?? null;
  const ENQ_PLAN: Array<[string, number]> = [['NEW', 10], ['CONTACTED', 9], ['VISITED', 7], ['APPLIED', 6], ['ENROLLED', 5], ['LOST', 3]];
  const SOURCES: Array<[string, number]> = [['Facebook', 14], ['Walk-in', 10], ['Referral', 8], ['Website', 8]];
  const enqRows: Prisma.AdmissionEnquiryCreateManyInput[] = [];
  const newAdmitList = [...newAdmits];
  const actRows: Prisma.CrmActivityCreateManyInput[] = [];
  const taskRows: Prisma.CrmTaskCreateManyInput[] = [];
  let en = 0;
  for (const [status, count] of ENQ_PLAN) {
    for (let k = 0; k < count; k++) {
      en++;
      const id = `${P}enq_${pad(en, 2)}`;
      const gender = chance(0.5) ? 'Male' : 'Female';
      const last = pick(SURNAME);
      const created = officeTime(addDays(TODAY, -(status === 'NEW' ? ri(0, 6) : status === 'CONTACTED' ? ri(3, 15) : ri(10, 60))));
      const source = weighted(SOURCES);
      const cls = weighted([['Play / KG', 9], ['Class 1', 7], ['Class 6', 8], ['Class 3', 4], ['Class 9', 5], ['Nursery', 4], ['Class 5', 3]]);
      const open = !['ENROLLED', 'LOST'].includes(status);
      const follow = open ? officeTime(addDays(TODAY, ri(-3, 7))) : null;
      const owner = chance(0.6) ? officerId : admin.id;
      enqRows.push({
        id,
        institutionId: I,
        branchId: branch.id,
        studentName: `${gender === 'Male' ? pick(BOY) : pick(GIRL)} ${last}`,
        guardianName: `${pick(FATHER_FIRST)} ${last}`,
        phone: phone(),
        email: chance(0.4) ? `${last.toLowerCase()}${ri(10, 99)}@gmail.com` : null,
        classInterested: cls,
        source,
        status: status as 'NEW',
        stageId: stageFor(status),
        notes: pick(['Wants admission for 2027 session. Asked about transport from Pallabi.', 'Sibling already studies in Class 4.', 'Asked about Hifz programme alongside general curriculum.', 'Interested in English version; wants to see the campus.', 'Asked about monthly fee and admission fee waiver.', 'Moving from Chattogram in January.']),
        assignedToUserId: owner,
        followUpAt: follow,
        nextStep: open ? pick(['Call back after 5 PM', 'Campus visit on Saturday', 'Send fee structure on WhatsApp', 'Collect birth certificate', 'Admission test on 15 December']) : null,
        priority: weighted([['NORMAL', 60], ['HIGH', 25], ['LOW', 15]]),
        lostReason: status === 'LOST' ? pick(['Chose a school closer to home', 'Fee too high for the family', 'No seat in Class 9 Science']) : null,
        stageChangedAt: status === 'NEW' ? null : addDays(created, ri(1, 5)),
        wonAt: status === 'ENROLLED' ? addDays(created, ri(7, 20)) : null,
        convertedStudentId: status === 'ENROLLED' ? (newAdmitList.shift() ?? null) : null,
        createdAt: created,
        updatedAt: created,
      });
      actRows.push({ id: `${id}_a1`, institutionId: I, enquiryId: id, type: 'CREATED', body: `Enquiry received via ${source}`, actorUserId: owner, actorName: owner === admin.id ? 'School Admin' : 'Ashraful Kabir', createdAt: created });
      if (status !== 'NEW') {
        actRows.push({ id: `${id}_a2`, institutionId: I, enquiryId: id, type: 'CALL', body: pick(['Called guardian, explained admission process and fees.', 'Guardian asked for a campus tour.', 'Shared fee structure and admission test syllabus.']), actorUserId: officerId, actorName: 'Ashraful Kabir', createdAt: addDays(created, 1) });
        actRows.push({ id: `${id}_a3`, institutionId: I, enquiryId: id, type: 'STAGE_CHANGE', body: `Moved to ${DEFAULT_STAGES.find((x) => x.status === status)!.name}`, actorUserId: officerId, actorName: 'Ashraful Kabir', createdAt: addDays(created, 2) });
      }
      if (open && (en % 4 === 0 || status === 'VISITED')) {
        const dueAt = officeTime(addDays(TODAY, ri(-2, 5)));
        const done = dueAt < TODAY && chance(0.5);
        taskRows.push({ id: `${P}task_${pad(en, 2)}`, institutionId: I, enquiryId: id, title: pick(['Follow-up call with guardian', 'Confirm campus visit time', 'Send admission form link', 'Remind about admission test', 'Collect previous school report card']), dueAt, assigneeUserId: en % 2 ? officerId : admin.id, done, doneAt: done ? dueAt : null, createdById: admin.id, createdAt: created });
      }
    }
  }
  taskRows.push({ id: `${P}task_g1`, institutionId: I, title: 'Boost Facebook post: Admission open 2027', notes: 'Budget ৳3,000, target Mirpur & Pallabi parents', dueAt: officeTime(addDays(TODAY, 2)), assigneeUserId: officerId, createdById: admin.id });
  await prisma.admissionEnquiry.createMany({ data: enqRows });
  await prisma.crmActivity.createMany({ data: actRows });
  await prisma.crmTask.createMany({ data: taskRows });

  // ── 10. Notices, events, holidays ───────────────────────────────────────
  const NOTICES: Array<[string, string, string, number]> = [
    ['Admission Open for 2027 Session / ২০২৭ শিক্ষাবর্ষে ভর্তি চলছে', 'Admission forms for Play to Class 9 are available at the school office and online. Admission test: 15 December 2026. ভর্তি ফরম স্কুল অফিস ও অনলাইনে পাওয়া যাচ্ছে।', 'ALL', 1],
    ['Annual Exam Results Published / বার্ষিক পরীক্ষার ফলাফল প্রকাশ', 'Results of the Annual Examination 2026 (Class 6–10) are now available in the guardian portal. বার্ষিক পরীক্ষার ফলাফল অভিভাবক পোর্টালে দেখা যাচ্ছে।', 'ALL', 3],
    ['December Tuition Fee Due by 10th / ডিসেম্বরের বেতন ১০ তারিখের মধ্যে', 'Please pay the December tuition fee by 10 December. You can pay at the counter or by bKash/Nagad and submit the TrxID in the portal. বিকাশ/নগদে পরিশোধ করে TrxID জমা দিন।', 'GUARDIANS', 2],
    ['Winter Vacation Notice / শীতকালীন ছুটির নোটিশ', 'The school will remain closed for winter vacation from 21 to 31 December 2026. Classes resume on 1 January 2027. ২১–৩১ ডিসেম্বর শীতকালীন ছুটি।', 'ALL', 5],
    ['Annual Sports Day 2026 / বার্ষিক ক্রীড়া প্রতিযোগিতা', 'Annual Sports Day will be held on 12 December at Mirpur Indoor Stadium. Students must report by 8:00 AM in sports uniform.', 'STUDENTS', 6],
    ['Parent–Teacher Meeting (Class 6–10) / অভিভাবক সমাবেশ', 'A parent–teacher meeting to discuss annual results will be held on Saturday, 14 December, 10 AM–1 PM. অভিভাবকদের উপস্থিতি কাম্য।', 'GUARDIANS', 8],
    ['Victory Day Celebration / মহান বিজয় দিবস উদযাপন', 'Victory Day programme on 16 December: flag hoisting at 8:00 AM, followed by cultural programme and art competition.', 'ALL', 10],
    ['Teachers: Submit Final Marks by 25 Nov / শিক্ষকদের নম্বর জমার শেষ তারিখ', 'All subject teachers must enter Annual Examination marks in the software by 25 November.', 'TEACHERS', 14],
  ];
  await prisma.notice.createMany({ data: NOTICES.map(([title, content, audience, ago], i) => ({ id: `${P}notice_${i + 1}`, institutionId: I, title, content, audience, publishedAt: officeTime(addDays(TODAY, -ago)), createdAt: officeTime(addDays(TODAY, -ago)) })) });
  await prisma.event.createMany({
    data: [
      { id: `${P}event_sports`, institutionId: I, academicYearId: year.id, title: 'Annual Sports Day 2026', description: 'Track events, football final and prize distribution.', category: 'SPORTS', type: 'SINGLE', startDate: d(2026, 12, 12), endDate: d(2026, 12, 12), startTime: '08:00', endTime: '15:00', venue: 'Mirpur Indoor Stadium', audience: ['STUDENTS', 'GUARDIANS', 'TEACHERS'], createdByUserId: admin.id },
      { id: `${P}event_ptm`, institutionId: I, academicYearId: year.id, title: 'Parent–Teacher Meeting (Class 6–10)', description: 'Discussion of annual results and 2027 preparation.', category: 'MEETING', type: 'SINGLE', startDate: d(2026, 12, 14), endDate: d(2026, 12, 14), startTime: '10:00', endTime: '13:00', venue: 'School auditorium', audience: ['GUARDIANS', 'TEACHERS'], createdByUserId: admin.id },
      { id: `${P}event_victory`, institutionId: I, academicYearId: year.id, title: 'Victory Day Celebration', description: 'Flag hoisting, cultural programme and art competition.', category: 'CELEBRATION', type: 'SINGLE', startDate: d(2026, 12, 16), endDate: d(2026, 12, 16), startTime: '08:00', endTime: '12:00', venue: 'School field', audience: ['STUDENTS', 'TEACHERS', 'STAFF'], createdByUserId: admin.id },
      { id: `${P}event_prize`, institutionId: I, academicYearId: year.id, title: 'Prize Giving & Hifz Graduation Ceremony', description: 'Awards for top results and Hifz completion (Hafez) certificates.', category: 'CELEBRATION', type: 'SINGLE', startDate: d(2026, 12, 19), endDate: d(2026, 12, 19), startTime: '15:00', endTime: '18:00', venue: 'School auditorium', audience: ['STUDENTS', 'GUARDIANS', 'TEACHERS'], createdByUserId: admin.id },
      { id: `${P}event_science`, institutionId: I, academicYearId: year.id, title: 'Science Fair 2026', description: 'Student projects from Class 6–10.', category: 'ACADEMIC', type: 'MULTIPLE', startDate: d(2026, 10, 20), endDate: d(2026, 10, 21), venue: 'Science building', audience: ['STUDENTS', 'GUARDIANS'], createdByUserId: admin.id },
    ],
  });
  const holRows: Prisma.HolidayCreateManyInput[] = [];
  for (let day = 21; day <= 31; day++) {
    const dt = d(2026, 12, day);
    if (dt.getUTCDay() === 5) continue;
    holRows.push({ id: `${P}hol_winter_${day}`, institutionId: I, date: dt, title: 'Winter Vacation', description: 'শীতকালীন ছুটি', type: 'SCHOOL' });
  }
  holRows.push({ id: `${P}hol_sports`, institutionId: I, date: d(2026, 12, 13), title: 'Holiday after Annual Sports Day', type: 'SCHOOL' });
  await prisma.holiday.createMany({ data: holRows, skipDuplicates: true });

  // ── 11. Character (akhlaq) ──────────────────────────────────────────────
  await prisma.characterSettings.upsert({ where: { institutionId: I }, update: {}, create: { institutionId: I, leaderboardEnabled: true, leaderboardPublic: false, notifyGuardians: true } });
  let traits = await prisma.characterTrait.findMany({ where: { institutionId: I, active: true } });
  if (traits.length === 0) {
    await prisma.characterTrait.createMany({ data: DEFAULT_TRAITS.map((t, i) => ({ id: `${P}trait_${i + 1}`, institutionId: I, ...t, scaleMin: 1, scaleMax: 5, weight: 1, sortOrder: i })) });
    traits = await prisma.characterTrait.findMany({ where: { institutionId: I, active: true } });
  }
  let badges = await prisma.characterBadge.findMany({ where: { institutionId: I, active: true } });
  if (badges.length === 0) {
    await prisma.characterBadge.createMany({
      data: [
        ...DEFAULT_BADGES.map((b, i) => ({ id: `${P}badge_${i + 1}`, institutionId: I, name: b.name, nameBn: b.nameBn, description: b.description, icon: b.icon, color: b.color, points: b.points, rule: b.rule, ruleThreshold: b.ruleThreshold ?? null, ruleStreakDays: b.ruleStreakDays ?? null, sortOrder: i })),
        { id: `${P}badge_4`, institutionId: I, name: 'Quran Star', nameBn: 'কুরআনের তারকা', description: 'Completed a para with Mumtaz.', icon: 'book', color: '#0f766e', points: 25, rule: 'NONE', sortOrder: 3 },
      ],
    });
    badges = await prisma.characterBadge.findMany({ where: { institutionId: I, active: true } });
  }
  const periodId = `${P}period_nov`;
  await prisma.characterPeriod.create({ data: { id: periodId, institutionId: I, name: 'November 2026', kind: 'MONTHLY', startDate: d(2026, 11, 1), endDate: d(2026, 11, 30), academicYearId: year.id, createdById: admin.id } });
  const charStudents = sortedStudents.filter((x) => ['Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8'].includes(x.class?.name ?? ''));
  const scoreRows: Prisma.CharacterScoreCreateManyInput[] = [];
  const commentRows: Prisma.CharacterCommentCreateManyInput[] = [];
  charStudents.forEach((st, si) => {
    const base = weighted([[5, 30], [4, 50], [3, 17], [2, 3]]);
    traits.forEach((t) => {
      scoreRows.push({ id: `${P}cs_${si}_${t.id.slice(-6)}`, institutionId: I, periodId, studentId: st.id, traitId: t.id, score: Math.max(1, Math.min(5, base + weighted([[0, 60], [1, 15], [-1, 25]]))), sectionId: st.sectionId, scoredById: admin.id });
    });
    if (si % 6 === 0) commentRows.push({ id: `${P}cc_${si}`, institutionId: I, periodId, studentId: st.id, comment: pick(['Always respectful and helpful to classmates.', 'Punctual and attentive in salah.', 'Needs to improve punctuality in the morning assembly.', 'Very polite; takes responsibility for class duties.']), authorId: admin.id });
  });
  await chunked(scoreRows, (b) => prisma.characterScore.createMany({ data: b }));
  await prisma.characterComment.createMany({ data: commentRows });
  const awardRows: Prisma.CharacterAwardCreateManyInput[] = [];
  const pointRows: Prisma.CharacterPointEntryCreateManyInput[] = [];
  shuffle([...charStudents]).slice(0, 45).forEach((st, i) => {
    const b = pick(badges);
    const at = officeTime(addDays(TODAY, -ri(1, 40)));
    const aid = `${P}award_${pad(i + 1, 2)}`;
    awardRows.push({ id: aid, institutionId: I, badgeId: b.id, studentId: st.id, periodId, source: 'MANUAL', points: b.points, reason: pick(['Helped a classmate with homework', 'Perfect attendance in November', 'Led the class during Victory Day rehearsal', 'Excellent Quran recitation', 'Kept the classroom clean all week']), awardedById: pick([admin.id, ...hifzTeachers.map((h) => h.id)]), awardedAt: at });
    pointRows.push({ id: `${P}pt_${pad(i + 1, 2)}`, institutionId: I, studentId: st.id, points: b.points, reason: `Badge: ${b.name}`, awardId: aid, createdById: admin.id, createdAt: at });
  });
  await prisma.characterAward.createMany({ data: awardRows });
  await prisma.characterPointEntry.createMany({ data: pointRows });

  // ── 12. AI: knowledge base, drafts, guardian questions ──────────────────
  const KB: Array<[string, string, string]> = [
    ['Admission policy 2027', 'admission', 'Admission for the 2027 session is open for Play, Nursery, KG and Class 1 to Class 9. Forms are available at the school office (Sat–Thu, 9 AM–3 PM) and online. Admission test for Class 1 and above: 15 December 2026 (Bangla, English, Mathematics). Required documents: online birth registration certificate, 2 passport photos, previous school report card and transfer certificate (Class 2+), guardian NID copy. Admission fee: ৳8,000 (Play–Class 5), ৳10,000 (Class 6–9). Siblings get 50% off the admission fee. Seats are limited; Class 9 Science has 40 seats.'],
    ['Tuition fee policy', 'fees', 'Monthly tuition fees: Play/KG ৳1,200, Nursery ৳1,300, Junior One ৳1,400, Class 1 ৳1,600, Class 2 ৳1,700, Class 3 ৳1,800, Class 4 ৳2,000, Class 5 ৳2,200, Class 6 ৳2,500, Class 7 ৳2,700, Class 8 ৳2,900, Class 9 ৳3,200, Class 10 ৳3,500. Fees are due by the 10th of each month. A late fine of ৳100 applies after the 15th. Pay at the school counter (cash) or by bKash Send Money to 01711000000 / Nagad to 01811000000 and submit the TrxID in the guardian portal; the office verifies within 24 hours. Siblings: 10% discount on the younger child. Zakat-funded scholarships are available for eligible families — apply at the office.'],
    ['School uniform', 'general', 'Boys: white shirt with school monogram, navy blue trousers, black shoes, navy sweater in winter. Girls: white kameez with navy blue salwar and white orna (Class 6+ white hijab allowed), black shoes. Sports day: white T-shirt with house colour. Uniforms are available at Mirpur-10 Shah Ali Market (Uniform Corner, shop 14). ID card must be worn every day.'],
    ['Exam schedule and grading', 'academic', 'The school holds three exams each year: First Term (April), Half Yearly (June) and Annual Examination (November). Class 6–10 follow the Bangladesh GPA grading: A+ 80–100 (5.0), A 70–79 (4.0), A- 60–69 (3.5), B 50–59 (3.0), C 40–49 (2.0), D 33–39 (1.0), F below 33. Annual Examination 2026 results were published on 30 November 2026 and are visible in the guardian portal. Students with unpaid dues for 3 months or more may have results withheld until dues are cleared.'],
    ['School transport', 'transport', 'School buses run on two routes: Route Alpha (Mirpur-10, Kazipara, Shewrapara, Farmgate) and Route Beta (Pallabi, Mirpur-11, Mirpur-12, Rupnagar). Monthly transport fee: ৳1,500. Pick-up starts at 6:45 AM; buses leave school at 1:30 PM (Class 1–5) and 2:30 PM (Class 6–10). Contact the transport officer at 01712000099.'],
    ['School timing and holidays', 'general', 'School hours: Saturday to Thursday. Morning shift (Play–Class 5) 7:30 AM–12:30 PM; Day shift (Class 6–10) 8:00 AM–2:30 PM. Friday is the weekly holiday. Winter vacation 2026: 21–31 December; classes resume 1 January 2027. Government holidays follow the Bangladesh government calendar.'],
    ['Hifz programme', 'academic', 'The Hifz programme runs alongside the general curriculum for Class 2–7 students. Three halaqas: Abu Bakr (boys, Fajr batch 6:00–7:30 AM), Umar (boys, after Asr), Aisha (girls, 3:00–4:30 PM). Daily sabaq, sabqi and manzil are recorded and parents can follow progress in the guardian portal. Monthly Hifz fee: ৳1,000 (waived for orphans).'],
    ['Attendance and leave rules', 'general', 'Students must maintain at least 80% attendance to sit for the Annual Examination. For any absence, guardians should submit a leave application through the portal or a written note. Guardians receive an SMS when a student is absent. Late arrival after 8:15 AM is marked LATE; three LATEs count as one absence.'],
  ];
  await prisma.knowledgeDocument.createMany({ data: KB.map(([title, category, content], i) => ({ id: `${P}kb_${i + 1}`, institutionId: I, title, category, content, isActive: true, createdByUserId: admin.id, createdAt: addDays(TODAY, -(20 - i)), updatedAt: addDays(TODAY, -(20 - i)) })) });

  const draftRows: Prisma.AiDraftCreateManyInput[] = [];
  const interRows: Prisma.AiInteractionCreateManyInput[] = [];
  const sampleResults = resRows.filter((r) => r.subject === 'Mathematics' || r.subject === 'English').slice(0, 6);
  sampleResults.forEach((r, i) => {
    const m = Number(r.marksObtained);
    draftRows.push({ id: `${P}draft_rc_${i + 1}`, institutionId: I, feature: 'report_comment', entityType: 'ExamResult', entityId: r.id as string, content: m >= 80 ? `Excellent work in ${r.subject} (${m}/100). Keeps a strong grasp of concepts — keep practising higher-level problems.` : m >= 60 ? `Good progress in ${r.subject} (${m}/100). With regular practice of weak topics, an A+ is within reach.` : `${r.subject} needs more attention (${m}/100). Daily 30-minute practice and extra class support are recommended.`, status: 'DRAFT', createdByUserId: admin.id });
  });
  const gUsers = fams.filter((f) => f.guardianUserId).slice(0, 4);
  const QUESTIONS = ['আমার ছেলের নভেম্বরের বেতন কি জমা হয়েছে?', 'When will the Class 6 admission test results be published?', 'Can my daughter join the Hifz halaqa after school?', 'শীতকালীন ছুটি কবে থেকে শুরু?'];
  const ANSWERS = ['Your November tuition invoice is marked paid. December fee is due by 10 December.', 'Admission test results will be published on 18 December on the notice board and website.', 'Yes — Halaqa Aisha (girls) meets Sat–Thu 3:00–4:30 PM. Please contact the office to enrol.', 'শীতকালীন ছুটি ২১ ডিসেম্বর থেকে ৩১ ডিসেম্বর পর্যন্ত। ১ জানুয়ারি থেকে ক্লাস শুরু।'];
  gUsers.forEach((f, i) => {
    const iid = `${P}ai_gc_${i + 1}`;
    const at = officeTime(addDays(TODAY, -i));
    interRows.push({ id: iid, institutionId: I, userId: f.guardianUserId!, feature: 'guardian_chat', prompt: QUESTIONS[i], response: 'Queued for staff review', model: 'rules', status: 'SUCCESS', createdAt: at });
    draftRows.push({ id: `${P}draft_gc_${i + 1}`, institutionId: I, feature: 'guardian_chat', entityType: 'AiInteraction', entityId: iid, content: ANSWERS[i], status: i === 3 ? 'PUBLISHED' : 'DRAFT', createdByUserId: f.guardianUserId!, reviewedByUserId: i === 3 ? admin.id : null, reviewedAt: i === 3 ? addDays(at, 0.1) : null, createdAt: at });
  });
  const AI_LOG: Array<[string, string]> = [['knowledge_ask', 'What is the late fine for tuition?'], ['admission_assistant', 'Is there a Hifz programme?'], ['report_comment', 'Generate comments for Class 8 Mathematics'], ['fee_reminder', 'Draft reminder for overdue families'], ['attendance_summary', 'Summarise attendance for the last 30 days'], ['enrolment_forecast', 'Forecast 2027 enrolment']];
  AI_LOG.forEach(([feature, prompt], i) => interRows.push({ id: `${P}ai_log_${i + 1}`, institutionId: I, userId: admin.id, feature, prompt, response: 'OK', model: 'demo', isDemo: true, status: 'SUCCESS', createdAt: officeTime(addDays(TODAY, -i)) }));
  await prisma.aiInteraction.createMany({ data: interRows });
  await prisma.aiDraft.createMany({ data: draftRows });

  // ── 13. Everything else (HR, library, transport, inventory, ledger, comms, website …)
  const extraCounts = await seedExtras({
    I,
    admin,
    branch,
    year,
    accountantId,
    officerId,
    staffUsers: staffUsers.map((x) => ({ id: x.id, teacherId: x.teacherId, role: x.seed.role, name: `${x.seed.first} ${x.seed.last}` })),
    existingTeachers: existingTeachers.map((t) => ({ id: t.id, userId: t.userId, name: `${t.user.firstName} ${t.user.lastName}` })),
    kids,
    fams,
    students: sortedStudents,
    classes,
    newAdmits,
  });

  // ── Count table ──────────────────────────────────────────────────────────
  const scW = { institutionId: I, id: { startsWith: P } };
  const counts: Array<[string, number | string]> = [
    ['Students (showcase new)', studentRows.length],
    ['Students active total', allStudents.length],
    ['Guardians (new)', guardianRows.length],
    ['Guardian logins (new)', guardianUserRows.length],
    ['GuardianStudent links', gsRows.length],
    ['Families', familyRows.length],
    ['Staff users (new)', userRows.length],
    ['Teachers total', await prisma.teacher.count({ where: { user: { institutionId: I } } })],
    ['StaffProfiles', staffProfileRows.length],
    ['Invoices (Jul–Dec)', invRows.length],
    ['  PAID', invRows.filter((r) => r.status === 'PAID').length],
    ['  PARTIAL', invRows.filter((r) => r.status === 'PARTIAL').length],
    ['  UNPAID', invRows.filter((r) => r.status === 'UNPAID').length],
    ['  OVERDUE', invRows.filter((r) => r.status === 'OVERDUE').length],
    ['InvoicePeriods', periodRows.length],
    ['Payments', payRows.length],
    ['Collected ৳', payRows.reduce((sum, p) => sum + Number(p.amount), 0).toLocaleString('en-IN')],
    ['TrxID submissions P/A/R', `${subRows.filter((r) => r.status === 'PENDING').length}/${subRows.filter((r) => r.status === 'APPROVED').length}/${subRows.filter((r) => r.status === 'REJECTED').length}`],
    ['Attendance rows', await prisma.attendance.count({ where: scW })],
    ['Staff attendance rows', await prisma.staffAttendance.count({ where: scW })],
    ['Exam results', resRows.length],
    ['Exam timetable rows', ttUnique.length],
    ['Hifz halaqas / students', `3 / ${hifzStudentsCount}`],
    ['Hifz entries', entryRows.length],
    ['Hifz para rows', paraRows.length],
    ['Donation funds/campaigns/donors', `3 / 2 / ${donorRows.length}`],
    ['Donations', donationRows.length],
    ['Enquiries / activities / tasks', `${enqRows.length} / ${actRows.length} / ${taskRows.length}`],
    ['Notices / events / holidays', `${NOTICES.length} / 5 / ${holRows.length}`],
    ['Character scores / awards', `${scoreRows.length} / ${awardRows.length}`],
    ['Knowledge docs', KB.length],
    ['AI drafts / interactions', `${draftRows.length} / ${interRows.length}`],
    ...extraCounts,
  ];
  console.log('\n  Model                              Count');
  console.log('  ---------------------------------  ----------');
  for (const [k, v] of counts) console.log(`  ${k.padEnd(33)}  ${String(v)}`);
  console.log('\nShowcase seed complete.');
}

// =============================================================================
// Part 2 — remaining modules (HR & payroll, leave, library, transport,
// inventory, ledger, communication, appointments, lectures, ID cards, QR,
// developer, SMS credits, website). Same rules: every row id starts with P.
// =============================================================================

type ExtraCtx = {
  I: string;
  admin: { id: string };
  branch: { id: string };
  year: { id: string };
  accountantId: string;
  officerId: string;
  staffUsers: Array<{ id: string; teacherId?: string; role: string; name: string }>;
  existingTeachers: Array<{ id: string; userId: string; name: string }>;
  kids: Array<{ id: string; first: string; last: string; gender: string; cls: { name: string }; famIdx: number }>;
  fams: Array<{ guardianId: string; guardianUserId?: string; kids: Array<{ id: string }>; phone: string; last: string }>;
  students: Array<{ id: string; firstName: string; lastName: string; classId: string | null; sectionId: string | null; studentId: string; class: { name: string } | null }>;
  classes: Array<{ id: string; name: string; sections: Array<{ id: string; name: string }> }>;
  newAdmits: Set<string>;
};

const API = process.env.SHOWCASE_API || 'http://localhost:3001/api/v1';
const svgImg = (label: string, c1: string, c2: string) =>
  'data:image/svg+xml;base64,' +
  Buffer.from(
    `<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='800'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></linearGradient></defs><rect width='1200' height='800' fill='url(#g)'/><circle cx='980' cy='160' r='120' fill='#ffffff' fill-opacity='0.12'/><text x='600' y='420' font-family='Arial, sans-serif' font-size='54' font-weight='700' fill='#ffffff' text-anchor='middle'>${label.replace(/&/g, '&amp;')}</text></svg>`,
  ).toString('base64');
const PALETTE: Array<[string, string]> = [['#0f766e', '#134e4a'], ['#1e3a8a', '#312e81'], ['#c2550a', '#7c2d12'], ['#166534', '#14532d'], ['#9f1239', '#4c0519'], ['#334155', '#0f172a']];
const fakeFile = (name: string) => `data:text/plain;base64,${Buffer.from(`${name}\nDhaka City School — sample document for the showcase site.`).toString('base64')}`;

async function cleanupExtras(I: string) {
  const sc = { startsWith: P };
  // Website (only a site this script made).
  const site = await prisma.site.findUnique({ where: { institutionId: I } });
  if (site) {
    const marked = (site.settings as Record<string, unknown> | null)?.showcaseSeed === true;
    const ours = marked || (await prisma.siteProduct.count({ where: { siteId: site.id, id: sc } })) > 0;
    if (ours) await prisma.site.delete({ where: { id: site.id } });
  }
  await prisma.siteMedia.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.appointment.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { studentId: sc }, { teacherId: sc }] } });
  await prisma.appointmentAvailability.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { teacherId: sc }] } });
  await prisma.appointmentException.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { teacherId: sc }] } });
  await prisma.appointmentPtmEvent.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.assignment.deleteMany({ where: { institutionId: I, OR: [{ parentAssignmentId: sc }, { createdByUserId: sc, parentAssignmentId: { not: null } }] } });
  await prisma.assignment.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { createdByUserId: sc }] } });
  await prisma.lectureMaterialComment.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { lectureMaterialId: sc }, { authorUserId: sc }] } });
  await prisma.lectureMaterial.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { uploadedByUserId: sc }] } });

  await prisma.leaveRequest.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { applicantUserId: sc }, { leaveTypeId: sc }] } });
  await prisma.leaveType.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.payrollRecord.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { staffId: sc }] } });
  await prisma.staffSalaryComponent.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { staffId: sc }, { componentId: sc }] } });
  await prisma.salaryComponent.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.libraryIssue.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { bookId: sc }] } });
  await prisma.libraryBook.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.libraryFineRule.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.transportAssignment.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { routeId: sc }, { vehicleId: sc }] } });
  await prisma.transportStop.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { routeId: sc }] } });
  await prisma.transportRoute.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.transportVehicle.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.assetMaintenance.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { assetId: sc }] } });
  await prisma.assetAllocation.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { assetId: sc }, { allocatedToUserId: sc }] } });
  await prisma.asset.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.stockMovement.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { stockItemId: sc }] } });
  await prisma.stockItem.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.purchaseRecord.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.assetCategory.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.ledgerEntry.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.message.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { senderId: sc }, { receiverId: sc }, { groupId: sc }] } });
  await prisma.messageGroupMember.deleteMany({ where: { OR: [{ groupId: sc }, { userId: sc }] } });
  await prisma.messageGroup.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.messageCampaign.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.notificationDelivery.deleteMany({ where: { institutionId: I, notificationId: sc } });
  await prisma.notification.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.notificationBroadcast.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.supportTicketMessage.deleteMany({ where: { ticketId: sc } });
  await prisma.supportTicket.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.reportSchedule.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { savedViewId: sc }] } });
  await prisma.savedReportView.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.webhookDelivery.deleteMany({ where: { webhookId: sc } });
  await prisma.webhookEndpoint.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.apiKey.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.user.updateMany({ where: { institutionId: I, customRoleId: sc }, data: { customRoleId: null } });
  await prisma.customRole.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.userBranch.deleteMany({ where: { institutionId: I, OR: [{ branchId: sc }, { userId: sc }] } });
  await prisma.branch.deleteMany({ where: { institutionId: I, id: sc } });

  await prisma.idCard.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { templateId: sc }, { studentId: sc }, { staffId: sc }] } });
  await prisma.idCardTemplate.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.qrCheckIn.deleteMany({ where: { institutionId: I, OR: [{ id: sc }, { studentId: sc }, { userId: sc }] } });

  await prisma.smsMessage.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.smsCreditLedger.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.smsCreditPurchase.deleteMany({ where: { institutionId: I, id: sc } });
  await prisma.smsCreditPack.deleteMany({ where: { id: sc } });

  // Student portal logins made by part 2 (students are deleted in the main cleanup).
  await prisma.student.updateMany({ where: { institutionId: I, userId: sc }, data: { userId: null } });
}

async function apiCall(token: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = (await r.json().catch(() => ({}))) as { data?: unknown; message?: string; errors?: unknown };
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${j.message ?? ''} ${JSON.stringify(j.errors ?? '').slice(0, 300)}`);
  return j.data as any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

async function seedExtras(ctx: ExtraCtx): Promise<Array<[string, number | string]>> {
  const { I, admin, branch, accountantId, officerId } = ctx;
  const out: Array<[string, number | string]> = [];
  const teacherUsers = [...ctx.existingTeachers.map((t) => ({ userId: t.userId, teacherId: t.id, name: t.name })), ...ctx.staffUsers.filter((s) => s.teacherId).map((s) => ({ userId: s.id, teacherId: s.teacherId!, name: s.name }))];
  const academicTeachers = teacherUsers.filter((t) => !/hafez|hafeza/i.test(t.name));
  const allStaffUserIds = [...ctx.existingTeachers.map((t) => t.userId), ...ctx.staffUsers.map((s) => s.id)];
  const scStudents = ctx.students.filter((s) => s.id.startsWith(P));
  const sectionName = new Map(ctx.classes.flatMap((c) => c.sections.map((s) => [s.id, s.name] as const)));
  const guardianLogins = ctx.fams.filter((f) => f.guardianUserId);

  // ── Student portal logins (Class 8-B) for leave + assignment submissions ──
  const c8 = ctx.classes.find((c) => c.name === 'Class 8')!;
  const c8b = c8.sections.find((s) => s.name === 'B')!;
  const loginStudents = scStudents.filter((s) => s.sectionId === c8b.id).slice(0, 12);
  const studentUserRows: Prisma.UserCreateManyInput[] = loginStudents.map((s, i) => ({
    id: `${P}u_st_${pad(i + 1, 2)}`,
    institutionId: I,
    branchId: branch.id,
    email: `${s.firstName}.${s.lastName}.${s.studentId.slice(-4)}@student.dhakacityschool.edu.bd`.toLowerCase().replace(/\s+/g, ''),
    passwordHash: STUDENT_PW,
    role: 'STUDENT',
    firstName: s.firstName,
    lastName: s.lastName,
    emailVerifiedAt: new Date(),
  }));
  await prisma.user.createMany({ data: studentUserRows });
  for (let i = 0; i < loginStudents.length; i++) await prisma.student.update({ where: { id: loginStudents[i].id }, data: { userId: studentUserRows[i].id } });

  // ── HR: salary components + payroll Jul–Nov ──────────────────────────────
  const comps = [
    { id: `${P}comp_house`, name: 'House rent allowance', type: 'ALLOWANCE' as const, calcType: 'PERCENT_OF_BASE' as const, value: 40 },
    { id: `${P}comp_medical`, name: 'Medical allowance', type: 'ALLOWANCE' as const, calcType: 'FIXED' as const, value: 1000 },
    { id: `${P}comp_conv`, name: 'Conveyance', type: 'ALLOWANCE' as const, calcType: 'FIXED' as const, value: 800 },
    { id: `${P}comp_pf`, name: 'Provident fund (5%)', type: 'DEDUCTION' as const, calcType: 'PERCENT_OF_BASE' as const, value: 5 },
    { id: `${P}comp_tax`, name: 'Income tax (TDS)', type: 'DEDUCTION' as const, calcType: 'FIXED' as const, value: 0 },
  ];
  await prisma.salaryComponent.createMany({ data: comps.map((c) => ({ ...c, institutionId: I })) });
  const staffProfiles = await prisma.staffProfile.findMany({ where: { institutionId: I }, include: { user: true }, orderBy: { id: 'asc' } });
  const sscRows: Prisma.StaffSalaryComponentCreateManyInput[] = [];
  const payRows: Prisma.PayrollRecordCreateManyInput[] = [];
  const months = [7, 8, 9, 10, 11];
  const monthLong = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  staffProfiles.forEach((sp, si) => {
    const base = Number(sp.baseSalary);
    const tax = base >= 25000 ? 500 : 0;
    comps.forEach((c) => sscRows.push({ id: `${P}ssc_${si}_${c.id.slice(-4)}`, institutionId: I, staffId: sp.id, componentId: c.id, overrideValue: c.id.endsWith('tax') ? tax : null }));
    const inputs = comps.map((c) => ({ componentId: c.id, name: c.name, type: c.type, calcType: c.calcType, value: c.id.endsWith('tax') ? tax : c.value }));
    months.forEach((m) => {
      const bd = computePayrollBreakdown(base, inputs);
      const paidAt = d(2026, m, new Date(Date.UTC(2026, m, 0)).getUTCDate(), 5, 0);
      payRows.push({ id: `${P}pay_${si}_${m}`, institutionId: I, staffId: sp.id, payPeriod: `${monthLong[m - 1]} 2026`, baseSalary: base, allowances: bd.allowances, deductions: bd.deductions, netAmount: bd.netAmount, status: m === 11 && si % 7 === 3 ? 'UNPAID' : 'PAID', paidAt: m === 11 && si % 7 === 3 ? null : paidAt, breakdown: bd as unknown as Prisma.InputJsonValue, payslipNo: `PAY-${SLUG}-2026${pad(m, 2)}-${pad(si + 1, 4)}`, createdAt: d(2026, m, 25, 4) });
    });
  });
  await prisma.staffSalaryComponent.createMany({ data: sscRows });
  await prisma.payrollRecord.createMany({ data: payRows });
  out.push(['Salary components / staff links', `${comps.length} / ${sscRows.length}`], ['Payroll records (Jul–Nov)', payRows.length]);

  // ── Leave: types + staff and student requests ────────────────────────────
  const LT = [
    ['Casual Leave', true, '#0ea5e9', 'Up to 10 days a year'],
    ['Sick Leave', true, '#ef4444', 'Medical certificate needed after 2 days'],
    ['Earned Leave', true, '#16a34a', 'Accrues 1 day per month of service'],
    ['Maternity Leave', true, '#a855f7', '16 weeks, as per Bangladesh Labour Act'],
    ['Leave Without Pay', false, '#64748b', 'Unpaid leave with principal approval'],
  ] as const;
  await prisma.leaveType.createMany({ data: LT.map(([name, isPaid, color, description], i) => ({ id: `${P}lt_${i + 1}`, institutionId: I, name, isPaid, color, description })), skipDuplicates: true });
  const leaveTypes = await prisma.leaveType.findMany({ where: { institutionId: I } });
  const ltByName = (n: string) => leaveTypes.find((l) => l.name === n)?.id ?? null;
  const leaveRows: Prisma.LeaveRequestCreateManyInput[] = [];
  const staffLeavePlan: Array<[string, string, number, number, string]> = [
    ['PENDING', 'Casual Leave', 6, 1, 'Sister’s wedding in Cumilla'],
    ['PENDING', 'Sick Leave', 1, 2, 'Viral fever, doctor advised rest'],
    ['PENDING', 'Earned Leave', 22, 5, 'Family visit to Sylhet during winter'],
    ['PENDING', 'Casual Leave', 9, 1, 'Child’s school admission test'],
    ['APPROVED', 'Sick Leave', -12, 2, 'Dengue test and treatment'],
    ['APPROVED', 'Casual Leave', -20, 1, 'Personal work at passport office'],
    ['APPROVED', 'Earned Leave', -40, 3, 'Village visit (Barishal)'],
    ['APPROVED', 'Maternity Leave', -55, 112, 'Maternity leave'],
    ['APPROVED', 'Casual Leave', -8, 1, 'Bank loan documentation'],
    ['APPROVED', 'Sick Leave', -30, 1, 'Dental surgery'],
    ['REJECTED', 'Casual Leave', -3, 2, 'Personal trip'],
    ['REJECTED', 'Leave Without Pay', 12, 6, 'Umrah — requested during annual exam result week'],
  ];
  staffLeavePlan.forEach(([status, type, startIn, days, reason], i) => {
    const start = addDays(TODAY, startIn);
    const applicant = type === 'Maternity Leave' ? ctx.staffUsers.find((s) => s.name.startsWith('Rumana'))!.id : allStaffUserIds[(i * 3 + 2) % allStaffUserIds.length];
    const created = officeTime(addDays(start, -ri(3, 8)));
    leaveRows.push({ id: `${P}lv_s${i + 1}`, institutionId: I, applicantUserId: applicant, leaveTypeId: ltByName(type), startDate: start, endDate: addDays(start, days - 1), totalDays: days, reason, status: status as 'PENDING', reviewedByUserId: status === 'PENDING' ? null : admin.id, reviewedAt: status === 'PENDING' ? null : addDays(created, 1), reviewerComment: status === 'REJECTED' ? 'Not possible during exam/result period. Please apply for January.' : status === 'APPROVED' ? 'Approved. Arrange class cover with the coordinator.' : null, createdAt: created });
  });
  const studentLeavePlan: Array<[string, number, number, string]> = [
    ['PENDING', 2, 2, 'Going to Cumilla for my cousin’s wedding'],
    ['PENDING', 5, 1, 'Doctor’s appointment (eye check-up)'],
    ['PENDING', 1, 3, 'Fever and cold'],
    ['APPROVED', -6, 2, 'Fever'],
    ['APPROVED', -14, 1, 'Family emergency'],
    ['APPROVED', -18, 3, 'Chicken pox'],
    ['APPROVED', -25, 1, 'Grandfather’s milad mahfil'],
    ['APPROVED', -9, 1, 'Inter-school debate competition'],
    ['APPROVED', -33, 2, 'Village visit'],
    ['REJECTED', -2, 4, 'Family tour to Cox’s Bazar'],
  ];
  studentLeavePlan.forEach(([status, startIn, days, reason], i) => {
    const start = addDays(TODAY, startIn);
    const created = officeTime(addDays(start, -ri(1, 4)));
    leaveRows.push({ id: `${P}lv_st${i + 1}`, institutionId: I, applicantUserId: studentUserRows[i % studentUserRows.length].id as string, leaveTypeId: null, startDate: start, endDate: addDays(start, days - 1), totalDays: days, reason, status: status as 'PENDING', reviewedByUserId: status === 'PENDING' ? null : ctx.staffUsers[3].id, reviewedAt: status === 'PENDING' ? null : addDays(created, 1), reviewerComment: status === 'REJECTED' ? 'Leave for a tour during class days is not allowed.' : null, createdAt: created });
  });
  await prisma.leaveRequest.createMany({ data: leaveRows });
  out.push(['Leave types / requests', `${leaveTypes.length} / ${leaveRows.length}`]);

  // ── Library ─────────────────────────────────────────────────────────────
  if (!(await prisma.libraryFineRule.findUnique({ where: { institutionId: I } }))) {
    await prisma.libraryFineRule.create({ data: { id: `${P}libfine`, institutionId: I, finePerDay: 5, graceDays: 2, maxFine: 200 } });
  }
  const BANGLA_BOOKS: Array<[string, string, string]> = [
    ['পথের পাঁচালী', 'বিভূতিভূষণ বন্দ্যোপাধ্যায়', 'Novel'], ['গীতাঞ্জলি', 'রবীন্দ্রনাথ ঠাকুর', 'Poetry'], ['অগ্নিবীণা', 'কাজী নজরুল ইসলাম', 'Poetry'], ['দেবদাস', 'শরৎচন্দ্র চট্টোপাধ্যায়', 'Novel'],
    ['লালসালু', 'সৈয়দ ওয়ালীউল্লাহ', 'Novel'], ['পদ্মা নদীর মাঝি', 'মানিক বন্দ্যোপাধ্যায়', 'Novel'], ['আমার দেখা নয়াচীন', 'শেখ মুজিবুর রহমান', 'Memoir'], ['অসমাপ্ত আত্মজীবনী', 'শেখ মুজিবুর রহমান', 'Memoir'],
    ['একাত্তরের দিনগুলি', 'জাহানারা ইমাম', 'Liberation War'], ['আমার বন্ধু রাশেদ', 'মুহম্মদ জাফর ইকবাল', 'Children'], ['দীপু নাম্বার টু', 'মুহম্মদ জাফর ইকবাল', 'Children'], ['হাতকাটা রবিন', 'মুহম্মদ জাফর ইকবাল', 'Children'],
    ['বোতল ভূত', 'হুমায়ূন আহমেদ', 'Children'], ['নন্দিত নরকে', 'হুমায়ূন আহমেদ', 'Novel'], ['জোছনা ও জননীর গল্প', 'হুমায়ূন আহমেদ', 'Liberation War'], ['ঠাকুরমার ঝুলি', 'দক্ষিণারঞ্জন মিত্র মজুমদার', 'Children'],
    ['চাঁদের পাহাড়', 'বিভূতিভূষণ বন্দ্যোপাধ্যায়', 'Adventure'], ['ফেলুদা সমগ্র ১', 'সত্যজিৎ রায়', 'Detective'], ['প্রোফেসর শঙ্কু', 'সত্যজিৎ রায়', 'Science Fiction'], ['শেষের কবিতা', 'রবীন্দ্রনাথ ঠাকুর', 'Novel'],
    ['সঞ্চিতা', 'কাজী নজরুল ইসলাম', 'Poetry'], ['রূপসী বাংলা', 'জীবনানন্দ দাশ', 'Poetry'], ['কপালকুণ্ডলা', 'বঙ্কিমচন্দ্র চট্টোপাধ্যায়', 'Novel'], ['শ্রীকান্ত', 'শরৎচন্দ্র চট্টোপাধ্যায়', 'Novel'],
    ['সূর্য দীঘল বাড়ী', 'আবু ইসহাক', 'Novel'], ['কবি', 'তারাশঙ্কর বন্দ্যোপাধ্যায়', 'Novel'], ['আবদুল্লাহ', 'কাজী ইমদাদুল হক', 'Novel'], ['বিষাদ-সিন্ধু', 'মীর মশাররফ হোসেন', 'Novel'],
    ['মুক্তিযুদ্ধের ইতিহাস', 'মুনতাসীর মামুন', 'History'], ['বাংলাদেশের ইতিহাস', 'সিরাজুল ইসলাম', 'History'], ['সীরাতুন নবী (সা.)', 'আল্লামা শিবলী নোমানী', 'Islamic'], ['হাদিসের গল্প', 'মাওলানা মুহিউদ্দীন খান', 'Islamic'],
    ['কুরআনের গল্প', 'ড. আবদুস সালাম', 'Islamic'], ['নবীদের কাহিনী', 'মুহাম্মাদ আসাদুল্লাহ আল-গালিব', 'Islamic'], ['বিজ্ঞানের মজার খেলা', 'আব্দুল্লাহ আল-মুতী', 'Science'], ['আবিষ্কারের নেশায়', 'আব্দুল্লাহ আল-মুতী', 'Science'],
    ['গণিতের রঙ্গে', 'চমক হাসান', 'Mathematics'], ['গণিত অলিম্পিয়াড সহায়িকা', 'মুনির হাসান', 'Mathematics'], ['প্রোগ্রামিংয়ের চৌদ্দগোষ্ঠী', 'তামিম শাহরিয়ার সুবিন', 'Computer'], ['কম্পিউটার প্রোগ্রামিং', 'তামিম শাহরিয়ার সুবিন', 'Computer'],
    ['ছোটদের রবীন্দ্রনাথ', 'রবীন্দ্রনাথ ঠাকুর', 'Children'], ['ঝিঙে ফুল', 'কাজী নজরুল ইসলাম', 'Children'], ['টুনটুনির বই', 'উপেন্দ্রকিশোর রায়চৌধুরী', 'Children'], ['সোনার তরী', 'রবীন্দ্রনাথ ঠাকুর', 'Poetry'],
  ];
  const ENGLISH_BOOKS: Array<[string, string, string]> = [
    ['Treasure Island', 'Robert Louis Stevenson', 'Adventure'], ['Robinson Crusoe', 'Daniel Defoe', 'Adventure'], ['Oliver Twist', 'Charles Dickens', 'Classic'], ['Great Expectations', 'Charles Dickens', 'Classic'],
    ['The Adventures of Tom Sawyer', 'Mark Twain', 'Classic'], ['Little Women', 'Louisa May Alcott', 'Classic'], ['Charlotte’s Web', 'E. B. White', 'Children'], ['Matilda', 'Roald Dahl', 'Children'],
    ['Charlie and the Chocolate Factory', 'Roald Dahl', 'Children'], ['The Jungle Book', 'Rudyard Kipling', 'Children'], ['Gulliver’s Travels', 'Jonathan Swift', 'Classic'], ['Around the World in Eighty Days', 'Jules Verne', 'Adventure'],
    ['Twenty Thousand Leagues Under the Sea', 'Jules Verne', 'Science Fiction'], ['The Time Machine', 'H. G. Wells', 'Science Fiction'], ['Black Beauty', 'Anna Sewell', 'Children'], ['Heidi', 'Johanna Spyri', 'Children'],
    ['The Secret Garden', 'Frances Hodgson Burnett', 'Children'], ['Anne of Green Gables', 'L. M. Montgomery', 'Classic'], ['Wings of Fire', 'A. P. J. Abdul Kalam', 'Biography'], ['The Diary of a Young Girl', 'Anne Frank', 'Biography'],
    ['I Am Malala', 'Malala Yousafzai', 'Biography'], ['A Brief History of Time', 'Stephen Hawking', 'Science'], ['The Selfish Gene', 'Richard Dawkins', 'Science'], ['Sapiens: A Brief History of Humankind', 'Yuval Noah Harari', 'History'],
    ['The Alchemist', 'Paulo Coelho', 'Novel'], ['Animal Farm', 'George Orwell', 'Classic'], ['Lord of the Flies', 'William Golding', 'Classic'], ['To Kill a Mockingbird', 'Harper Lee', 'Classic'],
    ['The Old Man and the Sea', 'Ernest Hemingway', 'Classic'], ['Pride and Prejudice', 'Jane Austen', 'Classic'], ['Oxford Advanced Learner’s Dictionary', 'Oxford University Press', 'Reference'], ['Bangla Academy English–Bangla Dictionary', 'Bangla Academy', 'Reference'],
    ['High School English Grammar & Composition', 'Wren & Martin', 'Reference'], ['Concise Encyclopedia of Science', 'DK', 'Reference'], ['Atlas of the World', 'Oxford University Press', 'Reference'], ['Stories of the Prophets', 'Ibn Kathir', 'Islamic'],
    ['The Sealed Nectar', 'Safiur Rahman Mubarakpuri', 'Islamic'], ['Rich Dad Poor Dad', 'Robert Kiyosaki', 'Self-help'], ['Atomic Habits', 'James Clear', 'Self-help'], ['Harry Potter and the Philosopher’s Stone', 'J. K. Rowling', 'Fantasy'],
    ['The Hobbit', 'J. R. R. Tolkien', 'Fantasy'],
  ];
  const TEXTBOOKS: Array<[string, string, string]> = [];
  for (const cn of ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']) {
    for (const subj of ['Bangla', 'English for Today', 'Mathematics', 'Science', 'Bangladesh and Global Studies', 'ICT', 'Islam and Moral Education']) TEXTBOOKS.push([`${subj} — ${cn}`, 'NCTB', 'Textbook']);
  }
  const allBooks = [...BANGLA_BOOKS, ...ENGLISH_BOOKS, ...TEXTBOOKS].slice(0, 120);
  const bookRows: Prisma.LibraryBookCreateManyInput[] = allBooks.map(([title, author, category], i) => {
    const copies = category === 'Textbook' ? ri(6, 12) : category === 'Reference' ? ri(1, 3) : ri(2, 6);
    return { id: `${P}book_${pad(i + 1, 3)}`, institutionId: I, title, author, category, isbn: `978984${pad(ri(0, 9999999), 7)}`, publisher: category === 'Textbook' ? 'National Curriculum & Textbook Board' : /[ঀ-৿]/.test(title) ? pick(['অনন্যা', 'প্রথমা প্রকাশন', 'সময় প্রকাশন', 'বিশ্বসাহিত্য কেন্দ্র', 'ঐতিহ্য']) : pick(['Penguin Classics', 'Oxford University Press', 'HarperCollins', 'Puffin Books']), totalCopies: copies, availableCopies: copies, shelfLocation: `${String.fromCharCode(65 + (i % 8))}-${ri(1, 6)}`, createdAt: d(2026, ri(1, 6), ri(1, 28)) };
  });
  const issueRows: Prisma.LibraryIssueCreateManyInput[] = [];
  const readers = shuffle(scStudents.filter((s) => ['Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].includes(s.class?.name ?? '')));
  for (let i = 0; i < 42; i++) {
    const book = bookRows[ri(0, 84)];
    const st = readers[i];
    const kind = i < 22 ? 'ISSUED' : i < 33 ? 'OVERDUE' : 'RETURNED';
    const issueDate = kind === 'ISSUED' ? officeTime(addDays(TODAY, -ri(0, 12))) : kind === 'OVERDUE' ? officeTime(addDays(TODAY, -ri(17, 40))) : officeTime(addDays(TODAY, -ri(20, 60)));
    const dueDate = addDays(issueDate, 14);
    const lateDays = Math.max(0, Math.floor((TODAY.getTime() - dueDate.getTime()) / DAY) - 2);
    const returnDate = kind === 'RETURNED' ? addDays(issueDate, ri(7, 18)) : null;
    const fine = kind === 'OVERDUE' ? Math.min(200, lateDays * 5) : kind === 'RETURNED' && returnDate! > addDays(dueDate, 2) ? Math.round((returnDate!.getTime() - dueDate.getTime()) / DAY - 2) * 5 : 0;
    if (kind !== 'RETURNED') book.availableCopies = Math.max(0, Number(book.availableCopies) - 1);
    issueRows.push({ id: `${P}issue_${pad(i + 1, 3)}`, institutionId: I, bookId: book.id as string, studentId: st.id, issueDate, dueDate, returnDate, status: kind, fineAmount: Math.max(0, fine), createdAt: issueDate });
  }
  await prisma.libraryBook.createMany({ data: bookRows });
  await prisma.libraryIssue.createMany({ data: issueRows });
  out.push(['Library books / issues', `${bookRows.length} / ${issueRows.length} (${issueRows.filter((r) => r.status === 'OVERDUE').length} overdue)`]);

  // ── Transport ───────────────────────────────────────────────────────────
  const ROUTES: Array<{ name: string; fare: number; stops: Array<[string, string]> }> = [
    { name: 'Route 1 — Mirpur-10 to Farmgate', fare: 1500, stops: [['Mirpur-10 Circle', '06:50'], ['Kazipara', '07:00'], ['Shewrapara', '07:06'], ['Agargaon', '07:15'], ['Farmgate', '07:25']] },
    { name: 'Route 2 — Pallabi & Mirpur-12', fare: 1600, stops: [['Pallabi Thana', '06:45'], ['Mirpur-12 Bus Stand', '06:52'], ['Mirpur-11', '07:00'], ['Rupnagar', '07:10']] },
    { name: 'Route 3 — Mohammadpur & Shyamoli', fare: 1800, stops: [['Mohammadpur Town Hall', '06:40'], ['Asad Gate', '06:48'], ['Shyamoli Square', '06:58'], ['Kallyanpur', '07:08'], ['Technical Mor', '07:15']] },
    { name: 'Route 4 — Uttara Sector 7 (express)', fare: 2200, stops: [['Uttara Sector 7', '06:30'], ['Airport', '06:45'], ['Kalshi', '07:00'], ['ECB Chattar', '07:10']] },
  ];
  const VEH: Array<[string, number, string]> = [['DHAKA METRO-JA-11-4827', 40, 'Md. Abul Kashem'], ['DHAKA METRO-JA-14-2290', 36, 'Shahjahan Mia'], ['DHAKA METRO-CHA-53-6614', 30, 'Rafiqul Islam (Raju)'], ['DHAKA METRO-JA-12-0975', 40, 'Nurul Amin']];
  await prisma.transportVehicle.createMany({ data: VEH.map(([reg, cap, driver], i) => ({ id: `${P}veh_${i + 1}`, institutionId: I, registrationNumber: reg, capacity: cap, driverName: driver, driverPhone: phone(), isActive: true })) });
  await prisma.transportRoute.createMany({ data: ROUTES.map((r, i) => ({ id: `${P}route_${i + 1}`, institutionId: I, name: r.name, stops: r.stops.map((s) => s[0]).join(', '), routeFare: r.fare, isActive: true })) });
  const stopRows: Prisma.TransportStopCreateManyInput[] = ROUTES.flatMap((r, i) => r.stops.map(([name, time], k) => ({ id: `${P}stop_${i + 1}_${k + 1}`, institutionId: I, routeId: `${P}route_${i + 1}`, name, sequence: k + 1, pickupTime: time, dropTime: `${13 + Math.floor((30 + k * 8) / 60)}:${pad((30 + k * 8) % 60, 2)}` })));
  await prisma.transportStop.createMany({ data: stopRows });
  const riders = shuffle([...scStudents]).slice(0, 82);
  const taRows: Prisma.TransportAssignmentCreateManyInput[] = riders.map((s, i) => {
    const r = i % 4;
    const stop = pick(stopRows.filter((x) => x.routeId === `${P}route_${r + 1}`));
    return { id: `${P}ta_${pad(i + 1, 3)}`, institutionId: I, studentId: s.id, routeId: `${P}route_${r + 1}`, vehicleId: `${P}veh_${r + 1}`, stopId: stop.id as string, pickupPoint: stop.name, assignedAt: d(2026, ri(1, 7), ri(1, 28)) };
  });
  await prisma.transportAssignment.createMany({ data: taRows, skipDuplicates: true });
  out.push(['Transport vehicles / routes / stops / riders', `4 / 4 / ${stopRows.length} / ${taRows.length}`]);

  // ── Inventory & assets ──────────────────────────────────────────────────
  const CATS = ['IT & Electronics', 'Furniture', 'Science Lab', 'Sports', 'Office & Stationery', 'Electrical'];
  await prisma.assetCategory.createMany({ data: CATS.map((name, i) => ({ id: `${P}acat_${i + 1}`, institutionId: I, name })), skipDuplicates: true });
  const cats = await prisma.assetCategory.findMany({ where: { institutionId: I } });
  const catId = (n: string) => cats.find((c) => c.name === n)?.id ?? null;
  const ASSETS: Array<[string, string, number, string, string, string]> = [
    ['Epson EB-X51 Projector', 'IT & Electronics', 62000, 'Room 301', 'ALLOCATED', 'Good'], ['Epson EB-X51 Projector', 'IT & Electronics', 62000, 'Room 305', 'ALLOCATED', 'Good'],
    ['HP ProDesk 400 Desktop (ICT Lab)', 'IT & Electronics', 68000, 'ICT Lab', 'ALLOCATED', 'Good'], ['HP ProDesk 400 Desktop (ICT Lab)', 'IT & Electronics', 68000, 'ICT Lab', 'ALLOCATED', 'Good'],
    ['Walton Laptop WN4', 'IT & Electronics', 55000, 'Principal office', 'ALLOCATED', 'Good'], ['Lenovo IdeaPad Slim 3 Laptop', 'IT & Electronics', 58000, 'Accounts office', 'ALLOCATED', 'Good'],
    ['Canon imageRUNNER 2206 Photocopier', 'IT & Electronics', 145000, 'Office', 'MAINTENANCE', 'Needs drum replacement'], ['HP LaserJet Pro M404 Printer', 'IT & Electronics', 38000, 'Exam control room', 'ALLOCATED', 'Good'],
    ['Hikvision CCTV system (16 cameras)', 'IT & Electronics', 185000, 'Campus', 'ALLOCATED', 'Good'], ['Samsung 65" Smart Board', 'IT & Electronics', 210000, 'Room 201', 'ALLOCATED', 'Good'],
    ['Gree 2-ton Split AC', 'Electrical', 92000, 'Principal office', 'ALLOCATED', 'Good'], ['Gree 1.5-ton Split AC', 'Electrical', 74000, 'ICT Lab', 'MAINTENANCE', 'Gas refill due'],
    ['Diesel Generator 30 kVA', 'Electrical', 850000, 'Generator room', 'AVAILABLE', 'Good'], ['IPS 2000VA', 'Electrical', 48000, 'Office', 'AVAILABLE', 'Fair'],
    ['Teacher’s desk (segun wood)', 'Furniture', 18500, 'Staff room', 'AVAILABLE', 'Good'], ['Steel almirah (Hatil)', 'Furniture', 24000, 'Exam control room', 'AVAILABLE', 'Good'],
    ['Conference table (12 seats)', 'Furniture', 65000, 'Meeting room', 'AVAILABLE', 'Good'], ['Student bench set (40 pcs)', 'Furniture', 180000, 'Class 6 rooms', 'AVAILABLE', 'Fair'],
    ['Olympus CX23 Microscope set (10)', 'Science Lab', 320000, 'Biology lab', 'AVAILABLE', 'Good'], ['Physics lab kit (optics & electricity)', 'Science Lab', 85000, 'Physics lab', 'AVAILABLE', 'Good'],
    ['Chemistry fume hood', 'Science Lab', 140000, 'Chemistry lab', 'AVAILABLE', 'Good'], ['Football goal posts (pair)', 'Sports', 45000, 'School field', 'AVAILABLE', 'Good'],
    ['Table tennis table (Butterfly)', 'Sports', 52000, 'Indoor games room', 'AVAILABLE', 'Good'], ['Cricket kit (full team)', 'Sports', 38000, 'Sports store', 'AVAILABLE', 'Fair'],
    ['Old Pentium desktop', 'IT & Electronics', 30000, 'Store', 'RETIRED', 'Not working'],
  ];
  const assetRows: Prisma.AssetCreateManyInput[] = ASSETS.map(([name, cat, cost, location, status, condition], i) => ({ id: `${P}asset_${pad(i + 1, 2)}`, institutionId: I, categoryId: catId(cat), name, code: `DCS-AST-${pad(i + 1, 3)}`, serialNo: `SN${ri(100000, 999999)}`, purchaseDate: d(ri(2019, 2026), ri(1, 10), ri(1, 28)), purchaseCost: cost, vendor: pick(['Ryans Computers', 'Star Tech', 'Hatil Furniture', 'Walton Plaza', 'Transcom Digital', 'Scientific Store, Nilkhet']), location, status: status as 'AVAILABLE', condition }));
  await prisma.asset.createMany({ data: assetRows });
  const allocRows: Prisma.AssetAllocationCreateManyInput[] = assetRows
    .filter((a) => a.status === 'ALLOCATED')
    .map((a, i) => ({ id: `${P}alloc_${i + 1}`, institutionId: I, assetId: a.id as string, allocatedToUserId: /Laptop/.test(a.name) ? (a.location === 'Accounts office' ? accountantId : admin.id) : i % 3 === 0 ? academicTeachers[i % academicTeachers.length].userId : null, allocatedToLocation: a.location, allocatedAt: d(2026, ri(1, 9), ri(1, 28)), note: 'Issued for daily use' }));
  await prisma.assetAllocation.createMany({ data: allocRows });
  const maintRows: Prisma.AssetMaintenanceCreateManyInput[] = [
    [7, -10, 'Drum unit replacement and servicing', 12500, 'IN_PROGRESS'], [12, 5, 'AC gas refill and cleaning', 3500, 'SCHEDULED'], [13, -45, 'Generator 6-monthly servicing', 8500, 'COMPLETED'],
    [9, -70, 'CCTV DVR hard disk replaced', 6200, 'COMPLETED'], [1, -30, 'Projector lamp replaced', 9800, 'COMPLETED'], [18, 12, 'Bench repair before 2027 session', 15000, 'SCHEDULED'],
  ].map(([n, inDays, desc, cost, status], i) => ({ id: `${P}maint_${i + 1}`, institutionId: I, assetId: `${P}asset_${pad(n as number, 2)}`, date: addDays(TODAY, inDays as number), description: desc as string, cost: cost as number, vendor: pick(['Ryans Service Centre', 'Cool Tech Engineering', 'Rahim Electric', 'Local carpenter']), status: status as string }));
  await prisma.assetMaintenance.createMany({ data: maintRows });
  const STOCK: Array<[string, string, number, number]> = [['A4 paper (Double A, ream)', 'ream', 46, 20], ['Whiteboard marker (box of 12)', 'box', 18, 10], ['Chalk (box)', 'box', 6, 10], ['Exam answer script (100 pcs)', 'packet', 35, 15], ['Printer toner HP 76A', 'pcs', 3, 4], ['Hand wash & cleaning supplies', 'set', 22, 8], ['First aid kit refill', 'kit', 5, 3], ['Attendance register', 'pcs', 40, 10]];
  const stockRows: Prisma.StockItemCreateManyInput[] = STOCK.map(([name, unit, qty, reorder], i) => ({ id: `${P}stock_${i + 1}`, institutionId: I, name, unit, quantity: qty, reorderLevel: reorder, sku: `ST-${pad(i + 1, 3)}`, categoryId: catId('Office & Stationery') }));
  await prisma.stockItem.createMany({ data: stockRows });
  const moveRows: Prisma.StockMovementCreateManyInput[] = [];
  stockRows.forEach((s, i) => {
    moveRows.push({ id: `${P}mv_${i + 1}_in`, institutionId: I, stockItemId: s.id as string, type: 'IN', quantity: Number(s.quantity) + 30, unitCost: [520, 1200, 180, 950, 7800, 650, 900, 120][i], reference: `PO-2026-${pad(i + 11, 3)}`, note: 'Received from vendor', createdByUserId: accountantId, createdAt: officeTime(addDays(TODAY, -ri(30, 70))) });
    moveRows.push({ id: `${P}mv_${i + 1}_out`, institutionId: I, stockItemId: s.id as string, type: 'OUT', quantity: 30, reference: 'Issued to departments', note: pick(['Annual exam', 'Class use', 'Office use']), createdByUserId: officerId, createdAt: officeTime(addDays(TODAY, -ri(1, 25))) });
  });
  await prisma.stockMovement.createMany({ data: moveRows });
  const purchRows: Prisma.PurchaseRecordCreateManyInput[] = [
    ['Nilkhet Stationery House', 'NSH-4471', -62, [['A4 paper (ream)', 50, 520], ['Exam answer script (100)', 40, 950]]],
    ['Star Tech & Engineering', 'STE-88213', -48, [['HP 76A toner', 5, 7800], ['USB keyboard + mouse', 10, 1100]]],
    ['Bashundhara Paper Mills (dealer)', 'BPM-1029', -20, [['Attendance register', 60, 120], ['Chalk (box)', 30, 180]]],
    ['Scientific Store, Nilkhet', 'SSN-552', -9, [['Chemistry reagents set', 1, 18500], ['Glassware set', 2, 6400]]],
  ].map(([vendor, inv, ago, items], i) => {
    const list = (items as Array<[string, number, number]>).map(([name, quantity, unitCost]) => ({ name, quantity, unitCost, total: quantity * unitCost }));
    return { id: `${P}purch_${i + 1}`, institutionId: I, vendor: vendor as string, invoiceNo: inv as string, date: addDays(TODAY, ago as number), totalAmount: list.reduce((s, x) => s + x.total, 0), items: list as unknown as Prisma.InputJsonValue, note: 'Paid by bank transfer', createdByUserId: accountantId };
  });
  await prisma.purchaseRecord.createMany({ data: purchRows });
  out.push(['Assets / allocations / maintenance', `${assetRows.length} / ${allocRows.length} / ${maintRows.length}`], ['Stock items / movements / purchases', `${stockRows.length} / ${moveRows.length} / ${purchRows.length}`]);

  // ── Ledger (manual expenses + other income, Jul–Dec) ────────────────────
  let accounts = await prisma.ledgerAccount.findMany({ where: { institutionId: I } });
  let categories = await prisma.ledgerCategory.findMany({ where: { institutionId: I } });
  if (!accounts.length) {
    await prisma.ledgerAccount.createMany({ data: DEFAULT_ACCOUNTS.map((a, i) => ({ institutionId: I, name: a.name, nameBn: a.nameBn, type: a.type, provider: a.provider ?? null, methods: a.methods, sortOrder: i })), skipDuplicates: true });
    accounts = await prisma.ledgerAccount.findMany({ where: { institutionId: I } });
  }
  if (!categories.length) {
    await prisma.ledgerCategory.createMany({ data: DEFAULT_CATEGORIES.map((c, i) => ({ institutionId: I, type: c.type, name: c.name, nameBn: c.nameBn, sortOrder: i })), skipDuplicates: true });
    categories = await prisma.ledgerCategory.findMany({ where: { institutionId: I } });
  }
  const acc = (type: string) => accounts.find((a) => a.type === type)?.id ?? accounts[0].id;
  const cat = (type: 'INCOME' | 'EXPENSE', name: string) => categories.find((c) => c.type === type && c.name === name)?.id ?? categories.find((c) => c.type === type)?.id ?? null;
  const ledgerRows: Prisma.LedgerEntryCreateManyInput[] = [];
  let ln = 0;
  const addLedger = (kind: 'INCOME' | 'EXPENSE', catName: string, date: Date, amount: number, party: string, note: string, account: string) => {
    if (date > TODAY) return;
    ln++;
    ledgerRows.push({ id: `${P}led_${pad(ln, 3)}`, institutionId: I, kind, status: 'APPROVED', date, amount, accountId: acc(account), categoryId: cat(kind, catName), branchId: branch.id, party, reference: `${kind === 'EXPENSE' ? 'EXP' : 'INC'}-2026-${pad(ln, 4)}`, note, createdById: accountantId, approvedById: admin.id, approvedAt: date, createdAt: officeTime(date) });
  };
  // December bills fall on or before today so the current month is not empty.
  const md = (m: number, day: number) => (m === 12 && TODAY.getUTCMonth() === 11 ? d(2026, 12, Math.max(1, Math.min(day, TODAY.getUTCDate()))) : d(2026, m, day));
  for (const m of [7, 8, 9, 10, 11, 12]) {
    addLedger('EXPENSE', 'Electricity', md(m, 8), ri(38, 52) * 1000, 'DESCO', `Electricity bill — ${monthLong[m - 1]}`, 'BANK');
    addLedger('EXPENSE', 'Water & gas', md(m, 9), ri(6, 9) * 1000, 'DWASA / Titas Gas', `Water & gas bill — ${monthLong[m - 1]}`, 'BANK');
    addLedger('EXPENSE', 'Internet & phone', md(m, 5), 4500, 'Link3 Technologies', 'Internet 60 Mbps + landline', 'MOBILE_WALLET');
    addLedger('EXPENSE', 'Stationery & printing', md(m, ri(12, 20)), ri(12, 28) * 1000, 'Nilkhet Stationery House', 'Office & classroom stationery', 'CASH');
    addLedger('EXPENSE', 'Repairs & maintenance', md(m, ri(10, 25)), ri(8, 35) * 1000, pick(['Rahim Electric', 'Local carpenter', 'Cool Tech Engineering']), 'Campus repairs', 'CASH');
    addLedger('EXPENSE', 'Transport & fuel', md(m, 28), ri(42, 55) * 1000, 'Meghna Filling Station', 'School bus diesel & maintenance', 'BANK');
    addLedger('EXPENSE', 'Food & entertainment', md(m, ri(3, 26)), ri(3, 7) * 1000, 'Various', 'Guest refreshment, staff meetings', 'CASH');
    addLedger('EXPENSE', 'Bank charges', md(m, 28), ri(4, 9) * 100, 'Islami Bank Bangladesh', 'Account maintenance & SMS charges', 'BANK');
    addLedger('INCOME', 'Book & stationery sale', md(m, ri(5, 20)), ri(8, 20) * 1000, 'School store', 'Diary, ID card and stationery sales', 'CASH');
  }
  addLedger('EXPENSE', 'Events & programmes', d(2026, 8, 15), 18000, 'Decorator', 'National Mourning Day programme', 'CASH');
  addLedger('EXPENSE', 'Events & programmes', d(2026, 10, 21), 26000, 'Various', 'Science Fair 2026', 'CASH');
  addLedger('EXPENSE', 'Events & programmes', d(2026, 11, 7), 35000, 'Annual exam', 'Question printing & invigilation honorarium', 'BANK');
  addLedger('EXPENSE', 'Taxes & fees', d(2026, 9, 30), 12000, 'City Corporation', 'Trade licence renewal & holding tax', 'BANK');
  addLedger('INCOME', 'Admission form sale', d(2026, 11, 20), 18500, 'Admission 2027', '37 admission forms @ ৳500', 'CASH');
  addLedger('INCOME', 'Admission form sale', addDays(TODAY, -1), 9500, 'Admission 2027', '19 admission forms @ ৳500', 'CASH');
  addLedger('INCOME', 'Hall / room rent', d(2026, 10, 18), 25000, 'Mirpur Debate Club', 'Auditorium rent for inter-school debate', 'BANK');
  // Cash and mobile-wallet collections are banked monthly; salaries go out from the bank.
  for (const m of [7, 8, 9, 10, 11]) {
    for (const [from, amount, note] of [['CASH', 380000, 'Cash collection deposited to Islami Bank'], ['MOBILE_WALLET', 300000, 'bKash/Nagad balance transferred to bank']] as const) {
      ln++;
      const date = d(2026, m, 27);
      ledgerRows.push({ id: `${P}led_${pad(ln, 3)}`, institutionId: I, kind: 'TRANSFER', status: 'APPROVED', date, amount, accountId: acc(from), toAccountId: acc('BANK'), branchId: branch.id, party: 'Islami Bank Bangladesh, Mirpur branch', reference: `TRF-2026-${pad(ln, 4)}`, note, createdById: accountantId, approvedById: admin.id, approvedAt: date, createdAt: officeTime(date) });
    }
  }
  await prisma.ledgerEntry.createMany({ data: ledgerRows });
  // Payroll rows have no payment method, so they land on the default account: make it the bank.
  await prisma.ledgerSettings.upsert({ where: { institutionId: I }, update: { defaultAccountId: acc('BANK') }, create: { institutionId: I, defaultAccountId: acc('BANK') } });
  for (const [type, amount] of [['CASH', 150000], ['BANK', 1850000]] as const) {
    await prisma.ledgerAccount.updateMany({ where: { id: acc(type), openingBalance: 0 }, data: { openingBalance: amount, openingDate: d(2026, 7, 1) } });
  }
  out.push(['Ledger manual entries', ledgerRows.length]);

  // ── Communication: messages, groups, campaigns, notifications, tickets ──
  const g1 = guardianLogins[0];
  const T = academicTeachers;
  const MSGS: Array<[string, string, string, number]> = [
    [admin.id, T[0].userId, 'Please submit the Class 8 annual exam marks by Thursday.', 9],
    [T[0].userId, admin.id, 'Done, sir. All Class 8 Mathematics marks are entered.', 8],
    [admin.id, T[1].userId, 'Can you prepare the English debate team list for Victory Day?', 6],
    [T[1].userId, admin.id, 'Yes, I will share the list of 6 students tomorrow.', 6],
    [g1.guardianUserId!, T[0].userId, 'Assalamu alaikum sir, how is my son doing in Mathematics?', 4],
    [T[0].userId, g1.guardianUserId!, 'Walaikum assalam. He is doing well; he needs more practice in geometry.', 4],
    [g1.guardianUserId!, T[0].userId, 'Thank you sir, we will arrange extra practice at home.', 3],
    [guardianLogins[1].guardianUserId!, admin.id, 'My daughter will be absent tomorrow due to a doctor’s appointment.', 2],
    [admin.id, guardianLogins[1].guardianUserId!, 'Noted. Please submit a leave request in the app as well.', 2],
    [accountantId, admin.id, 'November collection report is ready for your review.', 2],
    [admin.id, accountantId, 'Thanks. Please also send the defaulter list to class teachers.', 1],
    [guardianLogins[2].guardianUserId!, accountantId, 'I paid December fee by bKash and submitted the TrxID.', 1],
    [accountantId, guardianLogins[2].guardianUserId!, 'Received. We will approve it after checking the statement.', 0],
    [T[2].userId, T[3].userId, 'Can we swap the 3rd period on Sunday?', 1],
    [T[3].userId, T[2].userId, 'Sure, no problem.', 1],
    [officerId, admin.id, '5 new admission enquiries came from Facebook today.', 0],
  ];
  await prisma.message.createMany({ data: MSGS.map(([from, to, content, ago], i) => ({ id: `${P}msg_${pad(i + 1, 2)}`, institutionId: I, senderId: from, receiverId: to, content, read: ago > 1, createdAt: officeTime(addDays(TODAY, -ago)) })) });
  await prisma.messageGroup.createMany({
    data: [
      { id: `${P}mg_teachers`, institutionId: I, name: 'All Teachers', description: 'Every teaching staff member', createdByUserId: admin.id },
      { id: `${P}mg_guardians`, institutionId: I, name: 'Guardians with portal access', description: 'Guardians who use the parent app', createdByUserId: admin.id },
    ],
  });
  await prisma.messageGroupMember.createMany({
    data: [...T.map((t) => ({ groupId: `${P}mg_teachers`, userId: t.userId })), ...guardianLogins.map((f) => ({ groupId: `${P}mg_guardians`, userId: f.guardianUserId! }))],
    skipDuplicates: true,
  });
  await prisma.messageCampaign.createMany({
    data: [
      { id: `${P}camp_fee`, institutionId: I, channel: 'SMS', body: 'প্রিয় অভিভাবক, ডিসেম্বর মাসের বেতন ১০ তারিখের মধ্যে পরিশোধ করুন। বিকাশ: 01711000000। — ঢাকা সিটি স্কুল', audience: { roles: ['GUARDIAN'] }, status: 'SENT', sentAt: officeTime(addDays(TODAY, -2)), recipientCount: 386, successCount: 379, failureCount: 7, createdByUserId: admin.id, createdAt: officeTime(addDays(TODAY, -2)) },
      { id: `${P}camp_news`, institutionId: I, channel: 'EMAIL', subject: 'Annual Exam Results & Winter Vacation', body: 'Dear guardian,\n\nThe Annual Examination 2026 results are now available in the parent portal. Winter vacation runs from 21 to 31 December.\n\nRegards,\nDhaka City School', audience: { roles: ['GUARDIAN'] }, status: 'SENT', sentAt: officeTime(addDays(TODAY, -3)), recipientCount: 142, successCount: 138, failureCount: 4, createdByUserId: admin.id, createdAt: officeTime(addDays(TODAY, -3)) },
      { id: `${P}camp_sports`, institutionId: I, channel: 'IN_APP', subject: 'Annual Sports Day', body: 'Annual Sports Day on 12 December at Mirpur Indoor Stadium. Report by 8:00 AM.', audience: { roles: ['STUDENT', 'GUARDIAN', 'TEACHER'] }, status: 'SCHEDULED', scheduledAt: officeTime(addDays(TODAY, 4)), createdByUserId: admin.id },
    ],
  });
  const notifRows: Prisma.NotificationCreateManyInput[] = [];
  const bcastRows: Prisma.NotificationBroadcastCreateManyInput[] = [
    { id: `${P}bc_ptm`, institutionId: I, title: 'Parent–Teacher Meeting on 14 December', body: 'Guardians of Class 6–10 are invited to discuss annual results. 10 AM–1 PM, school auditorium.', target: 'GUARDIAN', sentByUserId: admin.id, recipientCount: guardianLogins.length, createdAt: officeTime(addDays(TODAY, -1)) },
    { id: `${P}bc_marks`, institutionId: I, title: 'Staff meeting on Saturday', body: 'All teachers: staff meeting on Saturday at 2 PM to finalise the 2027 academic calendar.', target: 'TEACHER', sentByUserId: admin.id, recipientCount: T.length, createdAt: officeTime(addDays(TODAY, -2)) },
  ];
  guardianLogins.forEach((f, i) => notifRows.push({ id: `${P}nt_g${i}`, institutionId: I, recipientUserId: f.guardianUserId!, type: 'CUSTOM', title: bcastRows[0].title, body: bcastRows[0].body, data: { broadcastId: bcastRows[0].id }, createdAt: bcastRows[0].createdAt as Date }));
  T.forEach((t, i) => notifRows.push({ id: `${P}nt_t${i}`, institutionId: I, recipientUserId: t.userId, type: 'CUSTOM', title: bcastRows[1].title, body: bcastRows[1].body, data: { broadcastId: bcastRows[1].id }, readAt: i % 2 ? new Date() : null, createdAt: bcastRows[1].createdAt as Date }));
  const ADMIN_BELL: Array<[string, string, string, string, number]> = [
    ['PAYMENT_RECEIVED', 'Payment received', 'bKash TrxID submitted for December tuition — waiting for approval.', '/fees?tab=trxids', 0],
    ['CUSTOM', 'New admission enquiry', 'Facebook lead: Class 6 admission enquiry from Pallabi.', '/admissions/enquiries', 0],
    ['FEE_REMINDER', 'Overdue fees', '93 invoices are overdue. Send reminders from the Dues page.', '/fees/dues', 1],
    ['CUSTOM', 'Leave request', '4 staff leave requests are waiting for approval.', '/leave/requests', 1],
    ['CUSTOM', 'Low stock', 'Printer toner HP 76A is below the reorder level.', '/inventory', 2],
    ['ABSENCE_ALERT', 'Attendance', '24 students absent today. 3 students absent 3 days in a row.', '/attendance', 0],
  ];
  ADMIN_BELL.forEach(([type, title, body, link, ago], i) => notifRows.push({ id: `${P}nt_a${i}`, institutionId: I, recipientUserId: admin.id, type, title, body, data: { link }, readAt: ago > 1 ? new Date() : null, createdAt: officeTime(addDays(TODAY, -ago)) }));
  await prisma.notificationBroadcast.createMany({ data: bcastRows });
  await prisma.notification.createMany({ data: notifRows });
  await prisma.supportTicket.createMany({
    data: [
      { id: `${P}tk_1`, institutionId: I, subject: 'How do I print admit cards for the 2027 admission test?', description: 'We need admit cards with photo for 120 applicants. Is there a bulk option?', status: 'RESOLVED', priority: 'NORMAL', createdByUserId: admin.id, createdAt: officeTime(addDays(TODAY, -12)) },
      { id: `${P}tk_2`, institutionId: I, subject: 'Request: custom sender ID “DCSCHOOL” for SMS', description: 'Please approve our masking sender ID so guardians recognise our SMS.', status: 'IN_PROGRESS', priority: 'HIGH', createdByUserId: admin.id, createdAt: officeTime(addDays(TODAY, -3)) },
    ],
  });
  await prisma.supportTicketMessage.createMany({
    data: [
      { id: `${P}tkm_1`, ticketId: `${P}tk_1`, authorUserId: admin.id, body: 'We need admit cards with photo for 120 applicants.', createdAt: officeTime(addDays(TODAY, -12)) },
      { id: `${P}tkm_2`, ticketId: `${P}tk_1`, authorUserId: admin.id, body: 'Found it under ID cards → Generate. Thank you!', createdAt: officeTime(addDays(TODAY, -11)) },
      { id: `${P}tkm_3`, ticketId: `${P}tk_2`, authorUserId: admin.id, body: 'Trade licence and request letter attached in email.', createdAt: officeTime(addDays(TODAY, -3)) },
    ],
  });
  out.push(['Messages / groups / campaigns', `${MSGS.length} / 2 / 3`], ['Notifications / broadcasts / tickets', `${notifRows.length} / ${bcastRows.length} / 2`]);

  // ── Appointments ─────────────────────────────────────────────────────────
  await prisma.appointmentSettings.upsert({ where: { institutionId: I }, update: {}, create: { institutionId: I, autoConfirm: false } });
  const apptTeachers = ctx.existingTeachers.slice(0, 5);
  const availRows: Prisma.AppointmentAvailabilityCreateManyInput[] = apptTeachers.flatMap((t, i) => [0, 2].map((dow) => ({ id: `${P}av_${i}_${dow}`, institutionId: I, teacherId: t.id, dayOfWeek: dow, startTime: '14:00', endTime: '16:00', slotMinutes: 15, capacity: 1, mode: (i === 4 && dow === 2 ? 'ONLINE' : 'IN_PERSON') as 'IN_PERSON', location: i === 4 && dow === 2 ? null : `Staff room, desk ${i + 1}`, meetingUrl: i === 4 && dow === 2 ? 'https://meet.google.com/dcs-ptm-demo' : null, createdByUserId: t.userId })));
  await prisma.appointmentAvailability.createMany({ data: availRows });
  const ptmDate = d(2026, 12, 14);
  await prisma.appointmentPtmEvent.create({ data: { id: `${P}ptm_dec`, institutionId: I, title: 'Annual Result PTM (Class 6–10)', date: ptmDate, startTime: '10:00', endTime: '13:00', slotMinutes: 10, capacity: 1, location: 'School auditorium', teacherIds: apptTeachers.map((t) => t.id), createdByUserId: admin.id } });
  const apptRows: Prisma.AppointmentCreateManyInput[] = [];
  const bookingFams = [...guardianLogins];
  const nextDow = (from: Date, dow: number, weeks: number) => {
    let x = addDays(from, weeks * 7);
    while (x.getUTCDay() !== dow) x = addDays(x, 1);
    return x;
  };
  const REASONS = ['Discuss annual exam result', 'Mathematics weakness', 'Behaviour in class', 'Hifz progress', 'Class 9 group selection (Science/Commerce)', 'Attendance concern'];
  for (let i = 0; i < 16; i++) {
    const f = bookingFams[i % bookingFams.length];
    const t = apptTeachers[i % apptTeachers.length];
    const isPtm = i >= 12;
    const day = isPtm ? ptmDate : i < 6 ? nextDow(addDays(TODAY, -21), i % 2 ? 2 : 0, Math.floor(i / 2)) : nextDow(TODAY, i % 2 ? 2 : 0, Math.floor((i - 6) / 3));
    const startMin = isPtm ? 10 * 60 + (i - 12) * 10 : 14 * 60 + (i % 8) * 15;
    const startAt = new Date(day.getTime() + (startMin - 360) * 60000);
    const past = startAt < TODAY;
    const status = past ? (i % 5 === 4 ? 'NO_SHOW' : 'ATTENDED') : i % 4 === 0 ? 'PENDING' : 'CONFIRMED';
    apptRows.push({ id: `${P}appt_${pad(i + 1, 2)}`, institutionId: I, teacherId: t.id, studentId: f.kids[0].id, guardianId: f.guardianId, bookedByUserId: f.guardianUserId!, startAt, endAt: new Date(startAt.getTime() + (isPtm ? 10 : 15) * 60000), dateKey: ymd(day), status: status as 'PENDING', availabilityId: isPtm ? null : `${P}av_${i % 5}_${day.getUTCDay() === 2 ? 2 : 0}`, ptmEventId: isPtm ? `${P}ptm_dec` : null, mode: 'IN_PERSON', location: isPtm ? 'School auditorium' : `Staff room, desk ${(i % 5) + 1}`, reason: pick(REASONS), decidedAt: status === 'PENDING' ? null : addDays(startAt, -2), decidedByUserId: status === 'PENDING' ? null : t.userId, outcomeAt: past ? startAt : null, staffNote: past && status === 'ATTENDED' ? 'Discussed progress; guardian will follow up with home practice.' : null, createdAt: addDays(startAt, -4) });
  }
  await prisma.appointment.createMany({ data: apptRows });
  out.push(['Appointment availability / bookings / PTM', `${availRows.length} / ${apptRows.length} / 1`]);

  // ── Lectures & assignments ───────────────────────────────────────────────
  const LECT: Array<[string, string, string, string, string]> = [
    ['Class 8', 'B', 'Mathematics', 'Algebraic expressions — class notes', 'NOTE'], ['Class 8', 'B', 'Science', 'Photosynthesis (slides)', 'SLIDE'], ['Class 8', 'B', 'English', 'Paragraph writing: Victory Day', 'NOTE'],
    ['Class 8', 'A', 'Mathematics', 'Pythagoras theorem — video lesson', 'VIDEO'], ['Class 9', 'A', 'Physics', 'Newton’s laws of motion', 'SLIDE'], ['Class 9', 'A', 'Chemistry', 'Periodic table trends', 'PDF'],
    ['Class 10', 'A', 'Higher Mathematics', 'Trigonometry formula sheet', 'PDF'], ['Class 10', 'B', 'Bangla', 'রচনা: বাংলাদেশের মুক্তিযুদ্ধ', 'NOTE'], ['Class 7', 'A', 'ICT', 'Introduction to Scratch programming', 'VIDEO'],
    ['Class 6', 'A', 'Bangladesh and Global Studies', 'Our Liberation War — timeline', 'SLIDE'], ['Class 6', 'B', 'Science', 'States of matter', 'NOTE'], ['Class 9', 'B', 'Accounting', 'Journal entries practice set', 'PDF'],
    ['Class 10', 'A', 'English', 'SSC model test 1 — reading', 'PDF'], ['Class 7', 'B', 'Mathematics', 'Fractions & decimals worksheet', 'PDF'], ['Class 8', 'B', 'Religious & Moral Education', 'Akhlaq and good manners', 'NOTE'],
  ];
  const teacherFor = (subject: string) => {
    const s = subject.toLowerCase();
    const ex = [...ctx.existingTeachers.map((t, i) => ({ userId: t.userId, exp: ['mathematics', 'english', 'science', 'bangla', 'history'][i] ?? '' })), ...ctx.staffUsers.filter((x) => x.teacherId).map((x) => ({ userId: x.id, exp: x.name }))];
    return (ex.find((t) => t.exp && s.includes(t.exp)) ?? ex[s.length % ex.length]).userId;
  };
  const lectRows: Prisma.LectureMaterialCreateManyInput[] = LECT.map(([cn, sec, subj, title, type], i) => ({ id: `${P}lect_${pad(i + 1, 2)}`, institutionId: I, branchId: branch.id, className: cn, sectionName: sec, subject: subj, title, description: `Study material for ${cn}-${sec}. Read before the next class.`, resourceType: type, fileUrl: type === 'VIDEO' ? `https://www.youtube.com/watch?v=dcs${pad(i + 1, 4)}demo` : `https://drive.google.com/file/d/dcs-showcase-${pad(i + 1, 3)}/view`, uploadedByUserId: teacherFor(subj), createdAt: officeTime(addDays(TODAY, -ri(1, 40))) }));
  await prisma.lectureMaterial.createMany({ data: lectRows });
  const ASSIGN: Array<[string, string, string, string, number]> = [
    ['Class 8', 'B', 'Mathematics', 'Exercise 4.2 — solve all problems', -3], ['Class 8', 'B', 'English', 'Write a letter to your friend about winter vacation', 4], ['Class 8', 'B', 'Science', 'Draw and label the parts of a flower', -1],
    ['Class 8', 'B', 'Bangla', 'রচনা: আমার প্রিয় শিক্ষক', 6], ['Class 9', 'A', 'Physics', 'Numerical problems: velocity & acceleration', 2], ['Class 10', 'A', 'Chemistry', 'Balance 20 chemical equations', 5],
    ['Class 7', 'A', 'ICT', 'Make a Scratch animation about Victory Day', 8], ['Class 6', 'A', 'Mathematics', 'Fractions worksheet 3', -6], ['Class 9', 'B', 'Accounting', 'Prepare a trial balance', 3], ['Class 10', 'B', 'English', 'Summary writing practice (3 passages)', 1],
  ];
  const asgRows: Prisma.AssignmentCreateManyInput[] = ASSIGN.map(([cn, sec, subj, title, dueIn], i) => ({ id: `${P}asg_${pad(i + 1, 2)}`, institutionId: I, branchId: branch.id, className: cn, sectionName: sec, subject: subj, title, instructions: 'Submit a clear photo or typed answer before the due date.', dueDate: officeTime(addDays(TODAY, dueIn)), createdByUserId: teacherFor(subj), createdAt: officeTime(addDays(TODAY, dueIn - 7)) }));
  await prisma.assignment.createMany({ data: asgRows });
  const subRows: Prisma.AssignmentCreateManyInput[] = [];
  asgRows.slice(0, 4).forEach((a, ai) => {
    studentUserRows.forEach((u, ui) => {
      if (rand() < (ai === 0 || ai === 2 ? 0.85 : 0.4)) subRows.push({ id: `${P}asub_${ai}_${ui}`, institutionId: I, branchId: branch.id, className: a.className, sectionName: a.sectionName, subject: a.subject, title: `Submission: ${a.title}`, instructions: 'Answer attached.', resourceType: 'IMAGE', fileUrl: `https://drive.google.com/file/d/dcs-sub-${ai}-${ui}/view`, createdByUserId: u.id as string, parentAssignmentId: a.id as string, createdAt: officeTime(addDays(TODAY, -ri(0, 3))) });
    });
  });
  await prisma.assignment.createMany({ data: subRows });
  out.push(['Lectures / assignments / submissions', `${lectRows.length} / ${asgRows.length} / ${subRows.length}`]);

  // ── ID cards + QR check-ins ──────────────────────────────────────────────
  const logo = svgImg('DCS', '#c2550a', '#7c2d12');
  await prisma.idCardTemplate.createMany({
    data: [
      { id: `${P}idt_student`, institutionId: I, title: 'Student ID 2026 (portrait)', applicableTo: 'STUDENT', primaryColor: '#c2550a', secondaryColor: '#0f172a', logoImage: logo, showFields: { admissionNo: true, name: true, class: true, fatherName: true, motherName: false, address: false, dob: true, bloodGroup: true } },
      { id: `${P}idt_staff`, institutionId: I, title: 'Staff ID 2026', applicableTo: 'STAFF', layout: 'HORIZONTAL', widthMm: 86, heightMm: 54, primaryColor: '#0f766e', secondaryColor: '#0f172a', logoImage: logo },
    ],
  });
  const cardStudents = scStudents.filter((s) => ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'].includes(s.class?.name ?? ''));
  const yr = TODAY.getUTCFullYear();
  const cardRows: Prisma.IdCardCreateManyInput[] = [
    ...cardStudents.map((s, i) => ({ id: `${P}card_s${i}`, institutionId: I, templateId: `${P}idt_student`, userType: 'STUDENT' as const, studentId: s.id, cardNumber: `${SLUG}-${yr}-${pad(i + 1, 6)}`, verifyToken: `${P}vt-s-${crypto.createHash('md5').update(s.id).digest('hex').slice(0, 16)}`, issuedAt: d(2026, 1, 15), expiresAt: d(2026, 12, 31) })),
    ...staffProfiles.map((sp, i) => ({ id: `${P}card_t${i}`, institutionId: I, templateId: `${P}idt_staff`, userType: 'STAFF' as const, staffId: sp.id, cardNumber: `${SLUG}-${yr}-${pad(cardStudents.length + i + 1, 6)}`, verifyToken: `${P}vt-t-${crypto.createHash('md5').update(sp.id).digest('hex').slice(0, 16)}`, issuedAt: d(2026, 1, 15), expiresAt: d(2027, 12, 31) })),
  ];
  await prisma.idCard.createMany({ data: cardRows });
  const presentToday = await prisma.attendance.findMany({ where: { institutionId: I, date: TODAY, status: { in: ['PRESENT', 'LATE'] }, studentId: { startsWith: P } }, select: { studentId: true, status: true } });
  const qrRows: Prisma.QrCheckInCreateManyInput[] = presentToday.slice(0, 260).map((a, i) => ({ id: `${P}qr_${i}`, institutionId: I, userId: officerId, studentId: a.studentId, scannedAt: new Date(TODAY.getTime() + (90 + (a.status === 'LATE' ? ri(16, 40) : ri(0, 14))) * 60000), method: 'QR', deviceInfo: 'Main gate kiosk (Android tablet)' }));
  await prisma.qrCheckIn.createMany({ data: qrRows });
  out.push(['ID card templates / cards', `2 / ${cardRows.length}`], ['QR check-ins today', qrRows.length]);

  // ── Reports, developer, branches, custom role ────────────────────────────
  await prisma.savedReportView.createMany({
    data: [
      { id: `${P}view_fin`, institutionId: I, userId: admin.id, name: 'Monthly fee collection (all classes)', reportKey: 'finance', filters: { range: 'this_month' }, isShared: true },
      { id: `${P}view_att`, institutionId: I, userId: admin.id, name: 'Weekly attendance — Class 6–10', reportKey: 'attendance', filters: { range: 'last_7_days' }, isShared: true },
      { id: `${P}view_adm`, institutionId: I, userId: admin.id, name: 'Admissions funnel 2027', reportKey: 'admissions', filters: {}, isShared: false },
    ],
  });
  await prisma.reportSchedule.createMany({
    data: [
      { id: `${P}sch_fin`, institutionId: I, savedViewId: `${P}view_fin`, cron: '0 9 1 * *', recipients: ['principal@dhakacityschool.edu.bd', 'accounts@dhakacityschool.edu.bd'], format: 'CSV', lastRunAt: d(2026, 12, 1, 3), createdByUserId: admin.id },
      { id: `${P}sch_att`, institutionId: I, savedViewId: `${P}view_att`, cron: '0 8 * * 6', recipients: ['principal@dhakacityschool.edu.bd'], format: 'CSV', lastRunAt: officeTime(addDays(TODAY, -5)), createdByUserId: admin.id },
    ],
  });
  const fakeKey = (label: string) => {
    const idHex = crypto.createHash('md5').update(label).digest('hex').slice(0, 8);
    return { keyPrefix: `psk_${idHex}`, keyHash: crypto.createHash('sha256').update(`showcase:${label}`).digest('hex') };
  };
  await prisma.apiKey.createMany({
    data: [
      { id: `${P}key_1`, institutionId: I, name: 'Tally accounting sync', ...fakeKey('tally'), scopes: ['fees:read'], lastUsedAt: officeTime(addDays(TODAY, -1)), createdByUserId: admin.id, createdAt: d(2026, 8, 3) },
      { id: `${P}key_2`, institutionId: I, name: 'Attendance display board', ...fakeKey('board'), scopes: ['attendance:read', 'students:read'], lastUsedAt: officeTime(TODAY), createdByUserId: admin.id, createdAt: d(2026, 10, 12) },
    ],
  });
  await prisma.webhookEndpoint.create({ data: { id: `${P}wh_1`, institutionId: I, url: 'https://hooks.dhakacityschool.example/sms-gateway', events: ['payment.received', 'invoice.overdue'], secret: crypto.createHash('sha256').update('wh-secret').digest('hex').slice(0, 32) } });
  await prisma.webhookDelivery.createMany({ data: Array.from({ length: 6 }, (_, i) => ({ id: `${P}whd_${i}`, webhookId: `${P}wh_1`, event: i % 3 === 2 ? 'invoice.overdue' : 'payment.received', payload: { invoiceNo: `INV-${SLUG}-2026-70${pad(i * 37 + 11, 4)}`, amount: [2500, 2900, 3200][i % 3] }, statusCode: i === 4 ? 500 : 200, success: i !== 4, attempt: i === 4 ? 2 : 1, createdAt: officeTime(addDays(TODAY, -i)) })) });
  await prisma.branch.create({ data: { id: `${P}branch_pallabi`, institutionId: I, name: 'Pallabi Campus (Primary)', nameBn: 'পল্লবী ক্যাম্পাস (প্রাথমিক)', address: 'Road 7, Block C, Pallabi, Mirpur-12, Dhaka', phone: '01711000002', email: 'pallabi@dhakacityschool.edu.bd' } });
  await prisma.customRole.create({ data: { id: `${P}role_admission`, institutionId: I, name: 'Admission Desk', nameBn: 'ভর্তি ডেস্ক', description: 'Handles enquiries, admissions and the website; can view students and fees.', baseRole: 'MANAGEMENT', rights: { admissions: ['view', 'create', 'edit', 'export'], students: ['view', 'create'], fees: ['view'], website: ['view', 'edit'] }, createdByUserId: admin.id } });
  await prisma.user.update({ where: { id: officerId }, data: { customRoleId: `${P}role_admission` } });
  out.push(['Saved views / schedules / API keys / webhooks', '3 / 2 / 2 / 1'], ['Branches added / custom roles', '1 / 1']);

  // ── SMS credits ─────────────────────────────────────────────────────────
  await prisma.smsCreditPack.createMany({
    data: [
      { id: `${P}pack_2k`, name: 'Starter 2,000 SMS', nameBn: 'স্টার্টার ২,০০০ এসএমএস', units: 2000, priceBdt: 600, sortOrder: 1 },
      { id: `${P}pack_5k`, name: 'Growth 5,000 SMS', nameBn: 'গ্রোথ ৫,০০০ এসএমএস', units: 5000, priceBdt: 1400, sortOrder: 2 },
    ],
  });
  await prisma.smsCreditPurchase.createMany({
    data: [
      { id: `${P}smsp_1`, institutionId: I, packId: `${P}pack_2k`, units: 2000, amount: 600, method: 'MANUAL', status: 'SUCCESS', receiptNumber: `SMS-${SLUG}-2026-0001`, reference: 'Bank deposit slip 44817', paidAt: d(2026, 8, 4, 5), initiatedByUserId: admin.id, recordedByUserId: admin.id, createdAt: d(2026, 8, 4, 5) },
      { id: `${P}smsp_2`, institutionId: I, packId: `${P}pack_5k`, units: 5000, amount: 1400, method: 'BKASH', status: 'SUCCESS', receiptNumber: `SMS-${SLUG}-2026-0002`, reference: `bKash ${trx(10)}`, paidAt: d(2026, 11, 2, 6), initiatedByUserId: admin.id, createdAt: d(2026, 11, 2, 6) },
    ],
  });
  const smsRows: Prisma.SmsMessageCreateManyInput[] = [];
  const SMS_TEXT: Array<[string, string]> = [
    ['FEE_REMINDER', 'প্রিয় অভিভাবক, {name}-এর ডিসেম্বরের বেতন ১০ তারিখের মধ্যে পরিশোধ করুন। — ঢাকা সিটি স্কুল'],
    ['ABSENCE_ALERT', 'Dear guardian, {name} was absent from school today. — Dhaka City School'],
    ['PAYMENT_RECEIVED', 'Payment received for {name}. Thank you. — Dhaka City School'],
    ['RESULT', '{name}-এর বার্ষিক পরীক্ষার ফলাফল প্রকাশিত হয়েছে। পোর্টালে দেখুন।'],
  ];
  for (let i = 0; i < 64; i++) {
    const st = scStudents[(i * 7) % scStudents.length];
    const fam = ctx.fams.find((f) => f.kids.some((k) => k.id === st.id));
    const [purpose, text] = SMS_TEXT[i % SMS_TEXT.length];
    const bn = /[ঀ-৿]/.test(text);
    const at = officeTime(addDays(TODAY, -Math.floor(i / 6)));
    const failed = i % 23 === 22;
    smsRows.push({ id: `${P}sms_${pad(i + 1, 3)}`, institutionId: I, to: canonical(fam?.phone ?? phone()), body: text.replace('{name}', st.firstName), segments: bn ? 2 : 1, encoding: bn ? 'UCS2' : 'GSM', purpose, provider: 'demo', status: failed ? 'FAILED' : 'DELIVERED', costUnits: failed ? 0 : bn ? 2 : 1, error: failed ? 'Number is switched off / unreachable' : null, sentAt: at, deliveredAt: failed ? null : new Date(at.getTime() + 8000), createdAt: at });
  }
  await prisma.smsMessage.createMany({ data: smsRows });
  const bulkUsed = 386 + 142 + 1180; // earlier campaign batches
  const msgUsed = smsRows.reduce((s, r) => s + Number(r.costUnits ?? 0), 0);
  const ledgerSms: Prisma.SmsCreditLedgerCreateManyInput[] = [];
  let bal = 0;
  const addSmsLedger = (type: 'PURCHASE' | 'DEDUCT' | 'BONUS', units: number, reason: string, at: Date, purchaseId?: string) => {
    bal += type === 'DEDUCT' ? -units : units;
    ledgerSms.push({ id: `${P}smsl_${ledgerSms.length + 1}`, institutionId: I, type, units, balanceAfter: bal, reason, purchaseId: purchaseId ?? null, actorUserId: admin.id, createdAt: at });
  };
  addSmsLedger('PURCHASE', 2000, 'Starter 2,000 SMS', d(2026, 8, 4, 5), `${P}smsp_1`);
  addSmsLedger('BONUS', 200, 'Welcome bonus', d(2026, 8, 4, 5));
  addSmsLedger('DEDUCT', 1180, 'Absence alerts & reminders (Aug–Oct)', d(2026, 10, 31, 10));
  addSmsLedger('PURCHASE', 5000, 'Growth 5,000 SMS', d(2026, 11, 2, 6), `${P}smsp_2`);
  addSmsLedger('DEDUCT', 142, 'Campaign: Annual exam results', officeTime(addDays(TODAY, -3)));
  addSmsLedger('DEDUCT', 386, 'Campaign: December fee reminder', officeTime(addDays(TODAY, -2)));
  addSmsLedger('DEDUCT', msgUsed, 'Automatic SMS (last 10 days)', officeTime(TODAY));
  await prisma.smsCreditLedger.createMany({ data: ledgerSms });
  await prisma.smsWallet.upsert({
    where: { institutionId: I },
    update: { balance: bal, totalPurchased: 7000, totalUsed: bulkUsed + msgUsed },
    create: { institutionId: I, balance: bal, totalPurchased: 7000, totalUsed: bulkUsed + msgUsed, lowBalanceThreshold: 500 },
  });
  out.push(['SMS balance / messages', `${bal} credits / ${smsRows.length}`]);

  // ── Website (via the API, like the builder UI) ───────────────────────────
  try {
    out.push(...(await seedWebsite(ctx)));
  } catch (e) {
    console.warn(`  ! Website step skipped: ${(e as Error).message}`);
    out.push(['Website', 'SKIPPED (backend API not reachable?)']);
  }
  return out;
}
const STUDENT_PW = bcrypt.hashSync('admin123', 10);

async function seedWebsite(ctx: ExtraCtx): Promise<Array<[string, number | string]>> {
  const { I, admin } = ctx;
  const existing = await prisma.site.findUnique({ where: { institutionId: I } });
  if (existing) {
    // An untouched default site (auto-created by opening the builder) is adopted; real work is never overwritten.
    const [pageCount, postCount] = await Promise.all([prisma.sitePage.count({ where: { siteId: existing.id } }), prisma.sitePost.count({ where: { siteId: existing.id } })]);
    if (existing.status !== 'DRAFT' || pageCount > 1 || postCount > 0) return [['Website', `kept existing non-showcase site (${existing.subdomain})`]];
  }
  const login = await apiCall(null, 'POST', '/auth/login', { email: 'schooladmin@peopleit.com', password: 'admin123', institutionCode: SLUG });
  const token = login.tokens.accessToken as string;
  await apiCall(token, 'GET', '/sites/me');
  const gen = await apiCall(token, 'POST', '/sites/me/generate', { tone: 'inspiring', languages: ['en', 'bn'] });
  let bidN = 0;
  const blk = (type: string, props: Record<string, unknown> = {}) => ({ type, props: { id: `${type}-sc${++bidN}`, ...props } });
  const page = (content: unknown[]) => ({ root: { props: {} }, content });
  const pages = (gen.pages as Array<{ slug: string; title: string; titleBn?: string; data: { root: unknown; content: unknown[] } }>).map((p) => {
    if (p.slug === '') {
      const c = [...p.data.content];
      c.splice(c.length - 1, 0, blk('LatestNews', { limit: 3 }), blk('EventsCalendar', {}), blk('AlbumGrid', {}));
      return { ...p, data: { ...p.data, content: c } };
    }
    if (p.slug === 'admissions') return { ...p, data: { ...p.data, content: [...p.data.content.slice(0, 2), blk('AdmissionCirculars', {}), ...p.data.content.slice(2)] } };
    if (p.slug === 'about') return { ...p, data: { ...p.data, content: [...p.data.content, blk('CommitteeList', {})] } };
    return p;
  });
  pages.push(
    { slug: 'news', title: 'News', titleBn: 'খবর', data: page([blk('Heading', { text: 'News & updates', textBn: 'খবর ও আপডেট' }), blk('LatestNews', { limit: 12 })]) },
    { slug: 'gallery', title: 'Gallery', titleBn: 'গ্যালারি', data: page([blk('Heading', { text: 'Photo gallery', textBn: 'ছবির গ্যালারি' }), blk('AlbumGrid', {})]) },
    { slug: 'downloads', title: 'Downloads', titleBn: 'ডাউনলোড', data: page([blk('Heading', { text: 'Downloads & circulars', textBn: 'ডাউনলোড ও বিজ্ঞপ্তি' }), blk('AdmissionCirculars', {}), blk('DownloadsList', {})]) },
    { slug: 'donate', title: 'Donate', titleBn: 'দান করুন', data: page([blk('Heading', { text: 'Support our students', textBn: 'আমাদের শিক্ষার্থীদের পাশে দাঁড়ান' }), blk('CampaignProgress', {}), blk('Donate', {})]) },
  );
  const navigation = {
    header: [
      { label: 'Home', labelBn: 'হোম', href: '/' },
      { label: 'About', labelBn: 'আমাদের সম্পর্কে', href: '/about' },
      { label: 'Admissions', labelBn: 'ভর্তি', href: '/admissions' },
      { label: 'Academics', labelBn: 'শিক্ষা কার্যক্রম', href: '/academics' },
      { label: 'Notices', labelBn: 'নোটিশ', href: '/notices' },
      { label: 'News', labelBn: 'খবর', href: '/news' },
      { label: 'Gallery', labelBn: 'গ্যালারি', href: '/gallery' },
      { label: 'More', labelBn: 'আরও', href: '/downloads', children: [{ label: 'Downloads', labelBn: 'ডাউনলোড', href: '/downloads' }, { label: 'Online courses', labelBn: 'অনলাইন কোর্স', href: '/courses' }, { label: 'School shop', labelBn: 'স্কুল শপ', href: '/shop' }, { label: 'Donate', labelBn: 'দান করুন', href: '/donate' }] },
      { label: 'Contact', labelBn: 'যোগাযোগ', href: '/contact' },
    ],
    footer: [
      { label: 'Admissions 2027', labelBn: 'ভর্তি ২০২৭', href: '/admissions' },
      { label: 'Notices', labelBn: 'নোটিশ', href: '/notices' },
      { label: 'Downloads', labelBn: 'ডাউনলোড', href: '/downloads' },
      { label: 'Contact', labelBn: 'যোগাযোগ', href: '/contact' },
    ],
  };
  await apiCall(token, 'POST', '/sites/me/apply-template', { templateKey: gen.templateKey ?? 'modern-campus', mode: 'replace', pages, navigation });
  await apiCall(token, 'PUT', '/sites/me', {
    theme: { primary: '#c2550a', accent: '#0f766e' },
    settings: { siteName: 'Dhaka City School', siteNameBn: 'ঢাকা সিটি স্কুল', tagline: 'Knowledge, character and service since 1998', taglineBn: '১৯৯৮ সাল থেকে জ্ঞান, চরিত্র ও সেবা', publicResults: true, social: { facebook: 'https://www.facebook.com/dhakacityschool.demo' }, shop: { enabled: true, codEnabled: true, shippingFee: 60 }, courses: { enabled: true } },
  });
  const site = await prisma.site.findUniqueOrThrow({ where: { institutionId: I } });
  const S = site.id;

  // Admission form (target ENQUIRY → lands in the CRM).
  const form = await apiCall(token, 'POST', '/sites/forms', {
    name: 'Online Admission Form 2027',
    target: 'ENQUIRY',
    fields: [
      { key: 'studentName', label: 'Student name', labelBn: 'শিক্ষার্থীর নাম', type: 'text', required: true },
      { key: 'guardianName', label: 'Guardian name', labelBn: 'অভিভাবকের নাম', type: 'text', required: true },
      { key: 'phone', label: 'Mobile number', labelBn: 'মোবাইল নম্বর', type: 'phone', required: true },
      { key: 'classInterested', label: 'Class', labelBn: 'শ্রেণি', type: 'select', required: true, options: ['Play', 'Nursery', 'KG', 'Class 1', 'Class 3', 'Class 6', 'Class 9'] },
      { key: 'dob', label: 'Date of birth', labelBn: 'জন্ম তারিখ', type: 'date', required: false },
      { key: 'message', label: 'Message', labelBn: 'বার্তা', type: 'textarea', required: false },
    ],
  });
  await prisma.siteFormSubmission.createMany({
    data: Array.from({ length: 5 }, (_, i) => ({ id: `${P}fsub_${i}`, formId: form.id, institutionId: I, data: { studentName: `${pick(BOY)} ${pick(SURNAME)}`, guardianName: `${pick(FATHER_FIRST)} ${pick(SURNAME)}`, phone: phone(), classInterested: pick(['Class 1', 'Class 6', 'KG', 'Class 9']), message: 'Please call me after 5 PM.' }, createdAt: officeTime(addDays(TODAY, -i)), readAt: i > 2 ? new Date() : null })),
  });

  // News posts.
  const POSTS: Array<[string, string, string, string[], number, number]> = [
    ['Annual Examination 2026 results published', 'Class 6–10 results are live in the parent portal; 38 students earned GPA 5.', '<p>The results of the <strong>Annual Examination 2026</strong> for Class 6–10 were published on 30 November. 38 students achieved a perfect GPA 5.00 and the overall pass rate was 97.6%.</p><p>Guardians can view detailed marksheets in the parent portal. Congratulations to all students and teachers!</p>', ['results', 'academics'], 3, 0],
    ['Admission open for the 2027 session', 'Forms for Play to Class 9 are available online and at the school office.', '<p>Admission for the 2027 session is now open for <strong>Play to Class 9</strong>. The admission test for Class 1 and above will be held on 15 December 2026.</p><ul><li>Online form: Admissions page</li><li>Office hours: Sat–Thu, 9 AM–3 PM</li><li>Sibling discount: 50% on admission fee</li></ul>', ['admission'], 8, 1],
    ['Science Fair 2026 — a day of young inventors', '64 projects from Class 6–10, from solar boats to smart dustbins.', '<p>Our Science Fair on 20–21 October featured 64 student projects. The <em>smart dustbin</em> team from Class 9 won first prize, followed by a solar-powered boat from Class 8.</p>', ['events', 'science'], 42, 2],
    ['Hifz graduation: 4 students complete the Qur’an', 'Four Hifz students completed all 30 paras this year, alhamdulillah.', '<p>Alhamdulillah, four students of our Hifz programme completed the memorisation of the entire Qur’an this year. They will receive their certificates at the Prize Giving Ceremony on 19 December.</p>', ['hifz', 'islamic'], 15, 3],
    ['Winter clothes drive: help 300 families', 'Students and guardians are collecting blankets for families in Mirpur.', '<p>Our Sadaqah fund’s <strong>Winter Clothes Drive 2026</strong> aims to give blankets to 300 families. You can donate at the school office or on the Donate page.</p>', ['donation', 'community'], 6, 4],
    ['Victory Day 2026 programme', 'Flag hoisting, cultural programme and an art competition on 16 December.', '<p>The school will celebrate Victory Day with flag hoisting at 8:00 AM, followed by a cultural programme and an art competition for Class 1–8.</p>', ['events'], 1, 5],
  ];
  for (const [title, excerpt, body, tags, ago, ci] of POSTS) {
    const post = await apiCall(token, 'POST', '/sites/posts', { title, excerpt, body, tags, status: 'PUBLISHED', publishedAt: officeTime(addDays(TODAY, -ago)).toISOString() });
    await prisma.sitePost.update({ where: { id: post.id }, data: { coverUrl: svgImg(title.split(' ').slice(0, 3).join(' '), PALETTE[ci][0], PALETTE[ci][1]) } });
  }

  // Portal content (DB): committee, albums, downloads, circular, media.
  const COMMITTEE: Array<[string, string, string, string]> = [
    ['Alhaj Mohammad Shahidul Islam', 'আলহাজ মোহাম্মদ শহিদুল ইসলাম', 'Chairman', 'সভাপতি'],
    ['Prof. Dr. Nasreen Akhter', 'প্রফেসর ড. নাসরীন আখতার', 'Principal & Member Secretary', 'অধ্যক্ষ ও সদস্য সচিব'],
    ['Engr. Kamal Uddin Ahmed', 'প্রকৌশলী কামাল উদ্দিন আহমেদ', 'Guardian Member', 'অভিভাবক সদস্য'],
    ['Mrs. Rokeya Begum', 'মিসেস রোকেয়া বেগম', 'Guardian Member (Female)', 'অভিভাবক সদস্য (মহিলা)'],
    ['Md. Abdul Mannan', 'মো. আব্দুল মান্নান', 'Teacher Representative', 'শিক্ষক প্রতিনিধি'],
    ['Advocate Faruk Hossain', 'অ্যাডভোকেট ফারুক হোসেন', 'Donor Member', 'দাতা সদস্য'],
    ['Dr. Shirin Sultana', 'ডা. শিরিন সুলতানা', 'Co-opted Member', 'কো-অপ্ট সদস্য'],
  ];
  await prisma.siteCommitteeMember.createMany({ data: COMMITTEE.map(([name, nameBn, role, roleBn], i) => ({ id: `${P}cm_${i + 1}`, siteId: S, institutionId: I, name, nameBn, role, roleBn, photoUrl: svgImg(name.split(' ').filter((w) => /^[A-Z]/.test(w)).slice(-2).map((w) => w[0]).join(''), PALETTE[i % 6][0], PALETTE[i % 6][1]), sortOrder: i })) });
  const ALBUMS: Array<[string, string, number, string[]]> = [
    ['Science Fair 2026', 'বিজ্ঞান মেলা ২০২৬', -43, ['Solar boat', 'Smart dustbin', 'Water filter', 'Robot arm', 'Prize giving', 'Judges visit']],
    ['Annual Sports 2025', 'বার্ষিক ক্রীড়া ২০২৫', -350, ['100m sprint', 'Football final', 'Tug of war', 'March past', 'Prize table', 'Champions']],
    ['Victory Day 2025', 'বিজয় দিবস ২০২৫', -352, ['Flag hoisting', 'Cultural show', 'Art competition', 'Parade', 'Wreath', 'Choir']],
    ['Hifz graduation 2026', 'হিফজ সমাপনী ২০২৬', -20, ['Dua mahfil', 'Certificates', 'Halaqa Abu Bakr', 'Halaqa Aisha', 'Guests', 'Family photo']],
  ];
  for (const [ai, [title, titleBn, ago, photos]] of ALBUMS.entries()) {
    const [c1, c2] = PALETTE[ai % 6];
    await prisma.siteAlbum.create({ data: { id: `${P}album_${ai + 1}`, siteId: S, institutionId: I, title, titleBn, coverUrl: svgImg(title, c1, c2), eventDate: addDays(TODAY, ago), status: 'PUBLISHED', sortOrder: ai, photos: { create: photos.map((cap, k) => ({ id: `${P}ph_${ai}_${k}`, url: svgImg(cap, PALETTE[(ai + k) % 6][0], PALETTE[(ai + k + 1) % 6][1]), caption: cap, sortOrder: k })) } } });
  }
  const DL: Array<[string, string, string]> = [
    ['Admission form 2027 (printable)', 'ভর্তি ফরম ২০২৭', 'Form'], ['Syllabus 2027 — Class 1 to 5', 'পাঠ্যসূচি ২০২৭ — ১ম–৫ম শ্রেণি', 'Syllabus'], ['Syllabus 2027 — Class 6 to 10', 'পাঠ্যসূচি ২০২৭ — ৬ষ্ঠ–১০ম শ্রেণি', 'Syllabus'],
    ['Academic calendar 2027', 'একাডেমিক ক্যালেন্ডার ২০২৭', 'Notice'], ['Annual exam routine 2026', 'বার্ষিক পরীক্ষার রুটিন ২০২৬', 'Notice'], ['Uniform & book list 2027', 'ইউনিফর্ম ও বইয়ের তালিকা ২০২৭', 'Notice'],
  ];
  await prisma.siteDownload.createMany({ data: DL.map(([title, titleBn, category], i) => ({ id: `${P}dl_${i + 1}`, siteId: S, institutionId: I, title, titleBn, category, fileUrl: fakeFile(title), publishedAt: officeTime(addDays(TODAY, -(i * 4 + 2))), status: 'PUBLISHED', sortOrder: i })) });
  await prisma.siteAdmissionCircular.create({
    data: {
      id: `${P}circ_2027`,
      siteId: S,
      institutionId: I,
      session: '2027',
      classNames: ['Play', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 6', 'Class 9'],
      title: 'Admission circular — 2027 session',
      titleBn: 'ভর্তি বিজ্ঞপ্তি — ২০২৭ শিক্ষাবর্ষ',
      body: '<p>Applications are invited for admission to Play–Class 9 for the 2027 session.</p><ul><li>Form sale: 15 November – 12 December 2026</li><li>Admission test (Class 1+): 15 December 2026, 10:00 AM</li><li>Result: 18 December 2026</li><li>Required: birth certificate, 2 photos, previous report card</li></ul>',
      startDate: d(2026, 11, 15),
      endDate: d(2026, 12, 12),
      fee: 500,
      formId: form.id,
      status: 'PUBLISHED',
    },
  });
  await prisma.siteMedia.createMany({ data: ALBUMS.map(([title], i) => ({ id: `${P}media_${i + 1}`, institutionId: I, url: svgImg(title, PALETTE[i][0], PALETTE[i][1]), kind: 'IMAGE' as const, name: `${title}.svg`, width: 1200, height: 800, alt: title, createdByUserId: admin.id })) });

  // Shop + courses.
  const PRODUCTS: Array<[string, string, string, number, number | null, number, string]> = [
    ['school-tie', 'School tie (striped)', 'স্কুল টাই', 250, null, 120, 'Uniform'],
    ['diary-2027', 'School diary 2027', 'স্কুল ডায়েরি ২০২৭', 180, 220, 300, 'Stationery'],
    ['sports-tshirt', 'Sports day T-shirt (house colours)', 'ক্রীড়া দিবসের টি-শার্ট', 450, null, 80, 'Uniform'],
    ['ssc-model-tests', 'SSC 2027 model test pack (PDF)', 'এসএসসি ২০২৭ মডেল টেস্ট (পিডিএফ)', 300, 400, 0, 'Digital'],
  ];
  await prisma.siteProduct.createMany({ data: PRODUCTS.map(([slug, name, nameBn, price, compare, stock, category], i) => ({ id: `${P}prod_${i + 1}`, siteId: S, institutionId: I, slug, name, nameBn, description: `${name} — official Dhaka City School item. Collect from the school office or get home delivery inside Dhaka.`, images: [svgImg(name.split(' ').slice(0, 3).join(' '), PALETTE[(i + 2) % 6][0], PALETTE[(i + 3) % 6][1])], price, compareAtPrice: compare, stock: category === 'Digital' ? null : stock, category, kind: category === 'Digital' ? 'DIGITAL' : 'PHYSICAL', status: 'PUBLISHED', sortOrder: i, sku: `DCS-${pad(i + 1, 3)}` })) });
  const COURSES: Array<[string, string, string, number, string, string, string[]]> = [
    ['ssc-math-crash', 'SSC Mathematics Crash Course', 'এসএসসি গণিত ক্র্যাশ কোর্স', 1500, 'Tariqul Islam', 'Intermediate', ['Algebra revision', 'Geometry theorems', 'Trigonometry', 'Statistics', 'Model test solving']],
    ['spoken-english', 'Spoken English for Class 6–8', 'স্পোকেন ইংলিশ (৬ষ্ঠ–৮ম)', 1200, 'Nazma Akter', 'Beginner', ['Greetings & introductions', 'Daily conversation', 'Telling a story', 'Presentation skills']],
    ['tajweed-basics', 'Tajweed Basics (free)', 'তাজবীদ শিক্ষা (ফ্রি)', 0, 'Hafez Qari Mohammad Yusuf', 'Beginner', ['Makharij al-huruf', 'Noon sakin & tanween', 'Meem sakin', 'Madd rules']],
  ];
  for (const [ci, [slug, title, titleBn, price, instructor, level, lessons]] of COURSES.entries()) {
    await prisma.siteCourse.create({
      data: {
        id: `${P}course_${ci + 1}`,
        siteId: S,
        institutionId: I,
        slug,
        title,
        titleBn,
        summary: `${lessons.length} lessons by ${instructor}`,
        description: `<p>${title} taught by ${instructor}. Short video lessons with practice sheets.</p>`,
        coverUrl: svgImg(title.split(' ').slice(0, 3).join(' '), PALETTE[(ci + 1) % 6][0], PALETTE[(ci + 4) % 6][1]),
        price,
        compareAtPrice: price ? price + 500 : null,
        level,
        language: 'Bangla',
        category: ci === 2 ? 'Islamic' : 'Academic',
        instructorName: instructor,
        durationText: `${lessons.length * 25} minutes`,
        status: 'PUBLISHED',
        sortOrder: ci,
        lessons: { create: lessons.map((l, k) => ({ id: `${P}les_${ci}_${k}`, institutionId: I, module: k < 2 ? 'Part 1' : 'Part 2', title: l, kind: 'TEXT', body: `<p>${l}: notes and practice questions.</p>`, durationMin: ri(15, 35), isFreePreview: k === 0, sortOrder: k })) },
      },
    });
  }

  // Mark as showcase-owned, then publish.
  await prisma.site.update({ where: { id: S }, data: { settings: { ...(site.settings as Record<string, unknown>), showcaseSeed: true } as Prisma.InputJsonValue } });
  const pub = await apiCall(token, 'POST', '/sites/me/publish');
  return [
    ['Website pages (published)', pub.pagesPublished],
    ['Website posts / albums / downloads', `${POSTS.length} / ${ALBUMS.length} / ${DL.length}`],
    ['Website products / courses / committee', `${PRODUCTS.length} / ${COURSES.length} / ${COMMITTEE.length}`],
    ['Website URL', `http://localhost:5173/s/${site.subdomain}/`],
  ];
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
