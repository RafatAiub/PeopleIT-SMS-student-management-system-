import { randomUUID } from 'crypto';
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { ConflictError, ValidationError } from '../../utils/AppError';
import { findOrCreateMainBranch } from '../academics/academics.repository';
import type { StarterDataDtoType } from './saas.dto';

// =============================================================================
// B044 — opt-in starter data, created ONLY when an admin asks for it from the
// setup wizard (POST /saas/onboarding/starter-data). Reading pages (GET
// /students/meta/classes, /meta/sections, /results/exams) used to create 13
// classes × 7 sections, a calendar-year session and three exams as a side
// effect; GET requests never write now.
// =============================================================================

export const DEFAULT_STARTER_CLASSES = [
  'KG', 'Nursery', 'Junior One',
  'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
  'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10',
];
export const DEFAULT_STARTER_SECTIONS = ['A', 'B'];

export async function createStarterData(institutionId: string, dto: StarterDataDtoType) {
  const classNames = [...new Set((dto.classes ?? DEFAULT_STARTER_CLASSES).map((c) => c.trim()).filter(Boolean))];
  const sectionNames = [...new Set((dto.sections ?? DEFAULT_STARTER_SECTIONS).map((s) => s.trim()).filter(Boolean))];

  const existing = await prisma.class.count({ where: { branch: { institutionId } } });
  if (existing > 0 && classNames.length > 0) {
    throw new ConflictError('This school already has classes. Add more on the Classes page instead.');
  }

  let sessionYear: { id: string; label: string } | null = null;
  if (dto.sessionYear) {
    const { label, startDate, endDate } = dto.sessionYear;
    if (endDate <= startDate) throw new ValidationError('The session must end after it starts');
    const clash = await prisma.academicYear.findFirst({ where: { institutionId, label }, select: { id: true } });
    if (clash) throw new ConflictError(`A session named '${label}' already exists`);
    const hasCurrent = await prisma.academicYear.count({ where: { institutionId, isCurrent: true } });
    sessionYear = await prisma.academicYear.create({
      data: { institutionId, label, startDate, endDate, isCurrent: hasCurrent === 0 },
      select: { id: true, label: true },
    });
  }

  let classes = 0;
  let sections = 0;
  if (classNames.length > 0) {
    const branch = await findOrCreateMainBranch(institutionId);
    const classRows = classNames.map((name, i) => ({ id: randomUUID(), branchId: branch.id, name, level: i + 1 }));
    const sectionRows = classRows.flatMap((cls) => sectionNames.map((name) => ({ id: randomUUID(), classId: cls.id, name })));
    await prisma.$transaction([
      prisma.class.createMany({ data: classRows }),
      prisma.section.createMany({ data: sectionRows }),
    ]);
    classes = classRows.length;
    sections = sectionRows.length;
  }

  let exams = 0;
  if (dto.standardExams) {
    const count = await prisma.exam.count({ where: { institutionId } });
    if (count === 0) {
      const year = (dto.sessionYear?.startDate ?? new Date()).getFullYear();
      const standard = [
        { name: 'Mid Term', startDate: new Date(`${year}-04-01`), endDate: new Date(`${year}-04-15`) },
        { name: 'Half Yearly', startDate: new Date(`${year}-07-01`), endDate: new Date(`${year}-07-15`) },
        { name: 'Final Term', startDate: new Date(`${year}-11-01`), endDate: new Date(`${year}-11-15`) },
      ];
      await prisma.exam.createMany({ data: standard.map((e) => ({ ...e, institutionId, isActive: true, isPublished: false })) });
      exams = standard.length;
    }
  }

  logger.info('Starter data created', { institutionId, classes, sections, exams, sessionYear: sessionYear?.label ?? null });
  return { classes, sections, exams, sessionYear };
}
