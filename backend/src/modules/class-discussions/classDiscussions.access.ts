import { prisma } from '../../config/prisma';
import { canReadPost, nameKey, type FeedAccess, type Membership } from './classDiscussions.logic';

// =============================================================================
// Class discussions — who may post to / read which class feed. Always scoped
// by institutionId. Kept apart from the service so the files module can ask
// "may this user open a class_post attachment?" without a circular import.
// =============================================================================

export interface CdUser {
  userId: string;
  role: string;
}

const ACTIVE_STUDENT = { status: 'ACTIVE' } as const;

/** Classes a teacher teaches: class teacher of a section, or a timetable slot in the class. */
async function teacherClassIds(institutionId: string, userId: string): Promise<Set<string>> {
  const out = new Set<string>();
  const teacher = await prisma.teacher.findFirst({ where: { userId, user: { institutionId } }, select: { id: true } });
  if (!teacher) return out;
  const [sections, slots] = await Promise.all([
    prisma.section.findMany({
      where: { classTeacherId: teacher.id, class: { branch: { institutionId } } },
      select: { classId: true },
    }),
    prisma.timetableSlot.findMany({
      where: { institutionId, teacherId: teacher.id },
      select: { branchId: true, className: true },
      distinct: ['branchId', 'className'],
    }),
  ]);
  for (const s of sections) out.add(s.classId);
  if (slots.length) {
    // TimetableSlot stores the class by name; match it within the same branch.
    const wanted = new Set(slots.map((s) => `${s.branchId}::${nameKey(s.className)}`));
    const classes = await prisma.class.findMany({
      where: { branch: { institutionId }, branchId: { in: [...new Set(slots.map((s) => s.branchId))] } },
      select: { id: true, branchId: true, name: true },
    });
    for (const c of classes) if (wanted.has(`${c.branchId}::${nameKey(c.name)}`)) out.add(c.id);
  }
  return out;
}

async function memberships(institutionId: string, user: CdUser): Promise<Membership[]> {
  if (user.role === 'STUDENT') {
    const rows = await prisma.student.findMany({
      where: { institutionId, userId: user.userId, ...ACTIVE_STUDENT, classId: { not: null } },
      select: { classId: true, sectionId: true },
    });
    return rows.map((r) => ({ classId: r.classId as string, sectionId: r.sectionId }));
  }
  if (user.role === 'GUARDIAN') {
    const rows = await prisma.student.findMany({
      where: {
        institutionId,
        ...ACTIVE_STUDENT,
        classId: { not: null },
        guardians: { some: { guardian: { userId: user.userId, institutionId } } },
      },
      select: { classId: true, sectionId: true },
    });
    return rows.map((r) => ({ classId: r.classId as string, sectionId: r.sectionId }));
  }
  return [];
}

export async function loadAccess(institutionId: string, user: CdUser): Promise<FeedAccess> {
  const admin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';
  return {
    admin,
    teachClassIds: !admin && user.role === 'TEACHER' ? await teacherClassIds(institutionId, user.userId) : new Set(),
    memberships: await memberships(institutionId, user),
  };
}

/**
 * Files hook (T16 purpose `class_post`): may this user open an attachment of
 * this post? Only while the post exists and the user can read it.
 */
export async function canOpenClassPostFile(institutionId: string, user: CdUser, postId: string): Promise<boolean> {
  const post = await prisma.classPost.findFirst({
    where: { id: postId, institutionId, deletedAt: null },
    select: { classId: true, sectionId: true },
  });
  if (!post) return false;
  return canReadPost(await loadAccess(institutionId, user), post);
}
