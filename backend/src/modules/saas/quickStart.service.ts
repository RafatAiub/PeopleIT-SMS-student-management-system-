import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { clearModuleCache } from '../institution/modules.service';
import { parseStoredModules } from '../institution/modules.registry';
import {
  QUICK_START_TEMPLATE_KEYS,
  QUICK_START_TEMPLATES,
  planQuickStart,
  quickStartSessionFor,
  sameName,
  templateForInstitutionType,
  type QuickStartTemplateKey,
} from './quickStart.templates';

// =============================================================================
// Day 1 in 10 minutes — GET/POST /saas/quick-start (SUPER_ADMIN, ADMIN).
// Every read and write is scoped by institutionId. The POST is idempotent:
// it only adds what is missing and runs under a per-school advisory lock, so a
// double click can never duplicate classes.
// =============================================================================

async function counts(institutionId: string) {
  const [classes, sections, subjects, feeHeads, students, academicYears, attendance, payments] = await Promise.all([
    prisma.class.count({ where: { branch: { institutionId } } }),
    prisma.section.count({ where: { class: { branch: { institutionId } } } }),
    prisma.subject.count({ where: { institutionId } }),
    prisma.feeCategory.count({ where: { institutionId } }),
    prisma.student.count({ where: { institutionId, status: 'ACTIVE' } }),
    prisma.academicYear.count({ where: { institutionId } }),
    prisma.attendance.count({ where: { institutionId } }),
    prisma.payment.count({ where: { invoice: { institutionId } } }),
  ]);
  return { classes, sections, subjects, feeHeads, students, academicYears, attendance, payments };
}

export async function getQuickStart(institutionId: string) {
  const [institution, c, current] = await Promise.all([
    prisma.institution.findUnique({ where: { id: institutionId }, select: { institutionType: true } }),
    counts(institutionId),
    prisma.academicYear.findFirst({ where: { institutionId, isCurrent: true }, select: { label: true } }),
  ]);
  const session = quickStartSessionFor(new Date());
  return {
    institutionType: institution?.institutionType ?? null,
    suggestedTemplate: templateForInstitutionType(institution?.institutionType),
    counts: c,
    session: {
      label: current?.label ?? session.label,
      exists: c.academicYears > 0,
      startDate: session.startDate,
      endDate: session.endDate,
    },
    templates: QUICK_START_TEMPLATE_KEYS.map((key) => {
      const t = QUICK_START_TEMPLATES[key];
      return {
        key,
        kind: t.kind,
        classes: t.classes,
        sections: t.sections,
        subjects: t.subjects,
        feeHeads: t.feeHeads.map(({ name, nameBn, frequency, tuition }) => ({ name, nameBn, frequency, tuition: Boolean(tuition) })),
      };
    }),
  };
}

export interface QuickStartResult {
  template: QuickStartTemplateKey;
  created: { classes: number; sections: number; subjects: number; offerings: number; feeHeads: number; sessionYear: string | null };
  skipped: { classes: string[]; subjects: string[]; feeHeads: string[]; sessionYear: boolean };
  /** Module switches this run turned on (coaching template → `coaching`). */
  modulesOn: string[];
}

export async function applyQuickStart(
  institutionId: string,
  dto: { template: QuickStartTemplateKey; tuitionAmount?: number },
): Promise<QuickStartResult> {
  const result = await prisma.$transaction(
    async (tx) => {
      // One run per school at a time: the second waits, then sees the first's rows.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`quick-start:${institutionId}`}))`;

      const [classes, subjects, feeHeads, academicYears, institution] = await Promise.all([
        tx.class.findMany({ where: { branch: { institutionId } }, select: { name: true } }),
        tx.subject.findMany({ where: { institutionId }, select: { id: true, name: true } }),
        tx.feeCategory.findMany({ where: { institutionId }, select: { name: true } }),
        tx.academicYear.count({ where: { institutionId } }),
        tx.institution.findUnique({ where: { id: institutionId }, select: { institutionType: true, modules: true } }),
      ]);

      const plan = planQuickStart(
        dto.template,
        {
          classNames: classes.map((c) => c.name),
          subjectNames: subjects.map((s) => s.name),
          feeHeadNames: feeHeads.map((f) => f.name),
          academicYears,
        },
        new Date(),
      );
      const tpl = plan.template;

      // ── Session year (only when the school has none) ──
      let sessionYear: string | null = null;
      if (plan.sessionYear) {
        const created = await tx.academicYear.create({
          data: { institutionId, ...plan.sessionYear, isCurrent: true },
          select: { label: true },
        });
        sessionYear = created.label;
      }

      // ── Classes + their sections (existing classes are left alone) ──
      let sectionCount = 0;
      if (plan.classes.length > 0) {
        const branch =
          (await tx.branch.findFirst({ where: { institutionId }, orderBy: { createdAt: 'asc' }, select: { id: true } })) ??
          (await tx.branch.create({ data: { institutionId, name: 'Main Branch' }, select: { id: true } }));
        const classRows = plan.classes.map((name) => ({ id: randomUUID(), branchId: branch.id, name, level: tpl.classes.indexOf(name) + 1 }));
        const sectionRows = classRows.flatMap((cls) => tpl.sections.map((name) => ({ id: randomUUID(), classId: cls.id, name })));
        await tx.class.createMany({ data: classRows });
        await tx.section.createMany({ data: sectionRows });
        sectionCount = sectionRows.length;
      }

      // ── Subjects (unique per school by name) + class offerings ──
      if (plan.subjects.length > 0) {
        await tx.subject.createMany({
          data: plan.subjects.map((s) => ({ institutionId, name: s.name, nameBn: s.nameBn })),
          skipDuplicates: true,
        });
      }
      const allSubjects = await tx.subject.findMany({ where: { institutionId }, select: { id: true, name: true } });
      const allClassNames = [...classes.map((c) => c.name), ...plan.classes];
      // An offering uses the school's own spelling of an existing class name.
      const classNameFor = (name: string) => allClassNames.find((c) => sameName(c, name)) ?? name;
      const subjectIdFor = (name: string) => allSubjects.find((s) => sameName(s.name, name))?.id;
      const offeringRows = plan.offerings.flatMap((o) => {
        const subjectId = subjectIdFor(o.subjectName);
        return subjectId ? [{ institutionId, className: classNameFor(o.className), subjectId, displayOrder: o.displayOrder }] : [];
      });
      const offerings = offeringRows.length
        ? (await tx.subjectOffering.createMany({ data: offeringRows, skipDuplicates: true })).count
        : 0;

      // ── Fee heads (amount 0 unless the admin typed a tuition amount) ──
      if (plan.feeHeads.length > 0) {
        await tx.feeCategory.createMany({
          data: plan.feeHeads.map((f) => ({
            institutionId,
            name: f.name,
            nameBn: f.nameBn,
            frequency: f.frequency,
            feeHeadType: f.feeHeadType,
            amount: new Prisma.Decimal(f.tuition && dto.tuitionAmount ? dto.tuitionAmount : 0),
          })),
        });
      }

      // Remember the type, but never overwrite one the admin chose in Settings.
      if (!institution?.institutionType) {
        await tx.institution.update({ where: { id: institutionId }, data: { institutionType: tpl.institutionType } });
      }

      // Coaching centre: switch on Coaching mode (batches, course fees, tutor
      // pay) unless the admin already chose a setting for it. The plan check
      // still applies when the module is resolved (resolveModules).
      const modulesOn: string[] = [];
      if (tpl.kind === 'coaching') {
        const stored = parseStoredModules(institution?.modules);
        if (stored.coaching === undefined) {
          await tx.institution.update({
            where: { id: institutionId },
            data: { modules: { ...stored, coaching: true } as Prisma.InputJsonValue },
          });
          modulesOn.push('coaching');
        }
      }

      return {
        modulesOn,
        template: dto.template,
        created: {
          classes: plan.classes.length,
          sections: sectionCount,
          subjects: plan.subjects.length,
          offerings,
          feeHeads: plan.feeHeads.length,
          sessionYear,
        },
        skipped: plan.skipped,
      };
    },
    { timeout: 30_000 },
  );

  if (result.modulesOn.length) clearModuleCache(institutionId);
  logger.info('Quick start applied', { institutionId, template: dto.template, ...result.created, modulesOn: result.modulesOn });
  return result;
}
