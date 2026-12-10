import { prisma } from '../../config/prisma';
import { teacherSectionIds } from '../reports/analytics.scope';

// =============================================================================
// B004 — who may message whom (server-side; the UI search only mirrors it).
//
//   staff ↔ staff                       always
//   office (ADMIN, SUPER_ADMIN, MANAGEMENT, ACCOUNTANT) ↔ guardian   always
//   ADMIN/SUPER_ADMIN ↔ student         always
//   TEACHER ↔ student                   the student is in one of the teacher's sections
//   TEACHER ↔ guardian                  one of the guardian's children is in one of them
//   everything else (student ↔ student, guardian ↔ guardian, student ↔
//   guardian, librarian ↔ guardian …)   refused
//
// "The teacher's sections" = class-teacher sections + timetable sections, the
// same rule attendance and analytics use. The check is symmetric, so a reply
// is always allowed exactly when the first message was.
// =============================================================================

const STAFF = new Set(['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'ACCOUNTANT', 'LIBRARIAN', 'TRANSPORT_OFFICER', 'MANAGEMENT']);
const OFFICE = new Set(['SUPER_ADMIN', 'ADMIN', 'MANAGEMENT', 'ACCOUNTANT']);
const ADMINS = new Set(['SUPER_ADMIN', 'ADMIN']);

export interface Party {
  id: string;
  role: string;
}

/** Section ids of the student linked to a STUDENT login, or of a GUARDIAN login's children. */
async function familySectionIds(institutionId: string, party: Party): Promise<string[]> {
  if (party.role === 'STUDENT') {
    const s = await prisma.student.findFirst({ where: { institutionId, userId: party.id }, select: { sectionId: true } });
    return s?.sectionId ? [s.sectionId] : [];
  }
  if (party.role === 'GUARDIAN') {
    const g = await prisma.guardian.findFirst({
      where: { institutionId, userId: party.id },
      select: { students: { select: { student: { select: { sectionId: true } } } } },
    });
    return (g?.students ?? []).map((l) => l.student.sectionId).filter((x): x is string => !!x);
  }
  return [];
}

export async function canMessage(institutionId: string, a: Party, b: Party): Promise<boolean> {
  if (STAFF.has(a.role) && STAFF.has(b.role)) return true;
  // Order the pair so `staff` is the staff side (if any) and `family` the other.
  const [staff, family] = STAFF.has(a.role) ? [a, b] : STAFF.has(b.role) ? [b, a] : [null, null];
  if (!staff || !family) return false; // neither side is staff
  if (family.role !== 'STUDENT' && family.role !== 'GUARDIAN') return false;

  if (family.role === 'GUARDIAN' && OFFICE.has(staff.role)) return true;
  if (family.role === 'STUDENT' && ADMINS.has(staff.role)) return true;
  if (staff.role !== 'TEACHER') return false;

  const [mine, theirs] = await Promise.all([
    teacherSectionIds(institutionId, staff.id),
    familySectionIds(institutionId, family),
  ]);
  return theirs.some((id) => mine.has(id));
}
