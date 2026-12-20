import * as examsRepository from './exams.repository';
import { previewSchoolSmsBatch, sendSchoolSmsBatch, type SchoolSmsBatchResult, type SchoolSmsTarget } from '../sms-credits/schoolSmsBatch';
import { prisma } from '../../config/prisma';
import { notifyResultsPublished } from '../results/results.service';
import { assertCanSendSchoolSms, getSmsCapacity } from '../sms-credits/smsCapacity';
import { NotFoundError, BadRequestError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { gradeForPercentage } from '../../utils/grading';
import type {
  CreateExamDtoType,
  UpdateExamDtoType,
  ExamListQueryDtoType,
  CreateTimetableDtoType,
  TimetableEntryDtoType,
  TimetableQueryDtoType,
  ExamResultQueryDtoType,
} from './exams.dto';

// ── Lookups ──────────────────────────────────────────────────────────────

// B044: read only. Sessions are created on the Session Year page or by the
// setup wizard's starter data — a GET never seeds a calendar-year session.
export async function listSessionYears(institutionId: string) {
  return examsRepository.findAcademicYears(institutionId);
}

async function assertExamRefsBelongToTenant(institutionId: string, data: CreateExamDtoType) {
  const year = await examsRepository.findAcademicYearById(institutionId, data.academicYearId);
  if (!year) throw new BadRequestError('Invalid session year');

  if (data.semesterId) {
    const semester = await examsRepository.findSemesterById(institutionId, data.semesterId);
    if (!semester) throw new BadRequestError('Invalid semester');
  }

  const uniqueClassIds = Array.from(new Set(data.classIds));
  const classes = await examsRepository.findClassesByIds(institutionId, uniqueClassIds);
  if (classes.length !== uniqueClassIds.length) {
    throw new BadRequestError('Some classes are invalid or belong to another institution');
  }
  return { ...data, classIds: uniqueClassIds as [string, ...string[]] };
}

// ── Exams ────────────────────────────────────────────────────────────────

export async function listExams(institutionId: string, query: ExamListQueryDtoType) {
  return examsRepository.findExams(institutionId, query);
}

async function getExamOrThrow(institutionId: string, id: string) {
  const exam = await examsRepository.findExamById(institutionId, id);
  if (!exam) throw new NotFoundError(`Exam with ID '${id}' not found`);
  return exam;
}

export async function createExam(institutionId: string, data: CreateExamDtoType) {
  const clean = await assertExamRefsBelongToTenant(institutionId, data);
  const exam = await examsRepository.createExam(institutionId, clean);
  logger.info('Exam created', { examId: exam.id, institutionId });
  return exam;
}

export async function updateExam(institutionId: string, id: string, data: UpdateExamDtoType) {
  await getExamOrThrow(institutionId, id);
  const clean = await assertExamRefsBelongToTenant(institutionId, data);
  const exam = await examsRepository.updateExam(institutionId, id, clean);
  logger.info('Exam updated', { examId: id, institutionId });
  return exam;
}

export async function setExamPublished(institutionId: string, id: string, isPublished: boolean) {
  await getExamOrThrow(institutionId, id);
  const exam = await examsRepository.setExamPublished(id, isPublished);
  logger.info('Exam publish state changed', { examId: id, institutionId, isPublished });
  return exam;
}

export async function deleteExam(institutionId: string, id: string) {
  await getExamOrThrow(institutionId, id);
  const resultsCount = await examsRepository.countExamResults(institutionId, id);
  if (resultsCount > 0) {
    throw new BadRequestError('Cannot delete exam because it has results registered. Delete results first.');
  }
  await examsRepository.deleteExam(institutionId, id);
  logger.info('Exam deleted', { examId: id, institutionId });
}

// ── Exam Timetable ───────────────────────────────────────────────────────

export async function listTimetable(institutionId: string, query: TimetableQueryDtoType) {
  return examsRepository.findTimetable(institutionId, query);
}

// B007: read-only exam routine for a student, or for each of a guardian's
// children. The class comes from the student's own record, never the client.
export async function listMyTimetable(institutionId: string, userId: string, role: string) {
  const students = await examsRepository.findOwnStudentsForRoutine(institutionId, userId, role);
  const classIds = [...new Set(students.map((s) => s.classId).filter((id): id is string => !!id))];
  const entries = classIds.length ? await examsRepository.findTimetableForClasses(institutionId, classIds) : [];
  return students.map((s) => ({
    studentId: s.id,
    name: `${s.firstName} ${s.lastName}`.trim(),
    className: s.class?.name ?? null,
    entries: s.classId ? entries.filter((e) => e.classId === s.classId) : [],
  }));
}

// The class must be one the exam is held for (or the exam is open to all
// classes), and every subject must be the tenant's own.
async function assertTimetableRefs(institutionId: string, examId: string, classId: string, subjectIds: string[]) {
  const exam = await getExamOrThrow(institutionId, examId);
  const [cls] = await examsRepository.findClassesByIds(institutionId, [classId]);
  if (!cls) throw new BadRequestError('Invalid class');
  if (exam.classes.length > 0 && !exam.classes.some((c) => c.class.id === classId)) {
    throw new BadRequestError(`${cls.name} is not part of exam "${exam.name}"`);
  }

  const uniqueSubjectIds = Array.from(new Set(subjectIds));
  if (uniqueSubjectIds.length !== subjectIds.length) {
    throw new BadRequestError('Each subject can only appear once in a timetable');
  }
  const subjects = await examsRepository.findSubjectsByIds(institutionId, uniqueSubjectIds);
  if (subjects.length !== uniqueSubjectIds.length) {
    throw new BadRequestError('Some subjects are invalid or belong to another institution');
  }
}

export async function createTimetable(institutionId: string, data: CreateTimetableDtoType) {
  const { examId, classId, entries } = data;
  await assertTimetableRefs(institutionId, examId, classId, entries.map((e) => e.subjectId));
  const rows = await examsRepository.upsertTimetableEntries(institutionId, examId, classId, entries);
  await examsRepository.syncExamDatesFromTimetable(examId);
  logger.info('Exam timetable saved', { institutionId, examId, classId, count: rows.length });
  return rows;
}

export async function updateTimetableEntry(institutionId: string, id: string, entry: TimetableEntryDtoType) {
  const existing = await examsRepository.findTimetableEntry(institutionId, id);
  if (!existing) throw new NotFoundError('Timetable entry not found');

  if (entry.subjectId !== existing.subjectId) {
    const [subject] = await examsRepository.findSubjectsByIds(institutionId, [entry.subjectId]);
    if (!subject) throw new BadRequestError('Invalid subject');
    const clash = await examsRepository.findTimetable(institutionId, { examId: existing.examId, classId: existing.classId });
    if (clash.some((row) => row.subjectId === entry.subjectId)) {
      throw new BadRequestError('This subject is already scheduled for this exam and class');
    }
  }

  const row = await examsRepository.updateTimetableEntry(id, entry);
  await examsRepository.syncExamDatesFromTimetable(existing.examId);
  return row;
}

export async function deleteTimetableEntry(institutionId: string, id: string) {
  const existing = await examsRepository.findTimetableEntry(institutionId, id);
  if (!existing) throw new NotFoundError('Timetable entry not found');
  await examsRepository.deleteTimetableEntry(id);
  await examsRepository.syncExamDatesFromTimetable(existing.examId);
}

// ── Exam Result (class summary) ──────────────────────────────────────────

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * One row per student in the class/section: totals across every subject
 * result recorded for the exam, percentage, grade (institution bands),
 * pass/fail against the exam timetable's passing marks where a subject can
 * be matched by name, and rank among students with results.
 */
export async function getClassResults(institutionId: string, query: ExamResultQueryDtoType) {
  const { examId, classId, sectionId } = query;
  await getExamOrThrow(institutionId, examId);
  const [cls] = await examsRepository.findClassesByIds(institutionId, [classId]);
  if (!cls) throw new BadRequestError('Invalid class');

  const students = await examsRepository.findClassStudents(institutionId, classId, sectionId);
  if (students.length === 0) return [];

  const [results, bands, timetable] = await Promise.all([
    examsRepository.findExamResultsForStudents(institutionId, examId, students.map((s) => s.id)),
    examsRepository.loadGradeBands(institutionId),
    examsRepository.findClassTimetableSubjects(institutionId, examId, classId),
  ]);

  const passingBySubject = new Map(
    timetable.map((t) => [t.subject.name.toLowerCase(), Number(t.passingMarks)] as const),
  );

  const byStudent = new Map<string, { total: number; obtained: number; subjects: number; failed: boolean }>();
  for (const r of results) {
    const acc = byStudent.get(r.studentId) ?? { total: 0, obtained: 0, subjects: 0, failed: false };
    const obtained = Number(r.marksObtained);
    acc.total += Number(r.maxMarks);
    acc.obtained += obtained;
    acc.subjects += 1;
    const passing = passingBySubject.get(r.subject.toLowerCase());
    if (passing !== undefined && obtained < passing) acc.failed = true;
    byStudent.set(r.studentId, acc);
  }

  const ranked = Array.from(byStudent.entries()).sort((a, b) => b[1].obtained - a[1].obtained);
  const rankByStudent = new Map<string, number>();
  ranked.forEach(([studentId, acc], i) => {
    // Ties share a rank (1, 2, 2, 4 ...).
    const prev = ranked[i - 1];
    const rank = prev && prev[1].obtained === acc.obtained ? rankByStudent.get(prev[0])! : i + 1;
    rankByStudent.set(studentId, rank);
  });

  return students.map((s) => {
    const acc = byStudent.get(s.id);
    const percentage = acc && acc.total > 0 ? round2((acc.obtained / acc.total) * 100) : null;
    return {
      id: s.id,
      studentId: s.studentId,
      firstName: s.firstName,
      lastName: s.lastName,
      rollNumber: s.rollNumber,
      avatarUrl: s.avatarUrl,
      section: s.section,
      subjectCount: acc?.subjects ?? 0,
      totalMarks: acc ? round2(acc.total) : null,
      obtainedMarks: acc ? round2(acc.obtained) : null,
      percentage,
      grade: percentage !== null ? gradeForPercentage(percentage, bands) : null,
      status: acc ? (acc.failed ? 'FAIL' : 'PASS') : null,
      rank: rankByStudent.get(s.id) ?? null,
    };
  });
}

// ── Parent loop (gap review D): "Results published — notify parents?" ──────

/**
 * Students with marks in this exam (tenant-scoped) as notification targets.
 * In-app + email go to the student and every guardian with a login; the SMS
 * goes to the guardians (else the student's own account, like absence SMS).
 */
async function examFamilyTargets(institutionId: string, examId: string, examName: string) {
  const rows = await prisma.examResult.findMany({
    where: { institutionId, examId },
    distinct: ['studentId'],
    select: { studentId: true },
  });
  const students = await prisma.student.findMany({
    where: { institutionId, id: { in: rows.map((r) => r.studentId) } },
    select: { id: true, firstName: true, lastName: true, userId: true, guardians: { select: { guardian: { select: { userId: true } } } } },
  });
  const studentIds: string[] = [];
  const everyone = new Set<string>();
  const smsTargets: SchoolSmsTarget[] = [];
  for (const s of students) {
    const guardianIds = s.guardians.map((g) => g.guardian.userId).filter((id): id is string => Boolean(id));
    const all = [s.userId, ...guardianIds].filter((id): id is string => Boolean(id));
    if (all.length === 0) continue;
    studentIds.push(s.id);
    all.forEach((id) => everyone.add(id));
    smsTargets.push({
      contextId: `${examId}:${s.id}:published`,
      recipientUserIds: guardianIds.length ? guardianIds : s.userId ? [s.userId] : [],
      vars: { examName, studentName: `${s.firstName} ${s.lastName}`.trim() },
      data: { link: '/results' },
    });
  }
  const smsRecipients = [...new Set(smsTargets.flatMap((t) => t.recipientUserIds))];
  return { studentIds, recipients: everyone.size, smsTargets, smsRecipients };
}

export async function previewResultsNotice(institutionId: string, examId: string) {
  const exam = await getExamOrThrow(institutionId, examId);
  const { studentIds, recipients, smsTargets, smsRecipients } = await examFamilyTargets(institutionId, examId, exam.name);
  const sms = await getSmsCapacity(institutionId);
  const [withPhone, smsPlan] = await Promise.all([
    smsRecipients.length
      ? prisma.user.count({ where: { institutionId, id: { in: smsRecipients }, phone: { not: null } } })
      : Promise.resolve(0),
    previewSchoolSmsBatch(institutionId, 'RESULTS_PUBLISHED', smsTargets, sms),
  ]);
  return {
    examName: exam.name,
    isPublished: exam.isPublished,
    students: studentIds.length,
    recipients,
    withPhone,
    smsPlan,
    sms,
  };
}

/**
 * Notify every student with marks in a PUBLISHED exam, plus their guardians:
 * in-app + email (free), SMS only when asked (school credits, plan-locked).
 * Own dedupe context (`…:published`) so it still goes out when marks entry
 * already notified; pressing it twice is a no-op per recipient/channel.
 * The SMS half reports honest counts (queued / already sent / no phone /
 * opted out / blocked for credits).
 */
export async function notifyResultsToFamilies(institutionId: string, examId: string, opts: { sms?: boolean }) {
  const exam = await getExamOrThrow(institutionId, examId);
  if (!exam.isPublished) throw new BadRequestError('Publish the exam before notifying parents');
  const cap = opts.sms ? await assertCanSendSchoolSms(institutionId) : null;
  const { studentIds, smsTargets } = await examFamilyTargets(institutionId, examId, exam.name);
  const r = await notifyResultsPublished(institutionId, examId, exam.name, studentIds, {
    channels: ['IN_APP', 'EMAIL'],
    contextSuffix: ':published',
  });
  const sms: SchoolSmsBatchResult | null = cap ? await sendSchoolSmsBatch(institutionId, 'RESULTS_PUBLISHED', smsTargets, cap) : null;
  logger.info('Results-published notice sent on request', { institutionId, examId, ...r, sms });
  return { ...r, sms };
}
