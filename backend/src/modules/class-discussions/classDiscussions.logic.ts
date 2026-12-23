// =============================================================================
// Class discussions — pure rules (no DB, no Express).
// =============================================================================

export const POST_MAX = 5000;
export const COMMENT_MAX = 1000;
export const MAX_ATTACHMENTS = 5;
/** Flood limits, counted from the database (so they hold across API processes). */
export const POST_LIMIT = { count: 30, windowMs: 60 * 60 * 1000 }; // 30 posts an hour
export const COMMENT_LIMIT = { count: 10, windowMs: 60 * 1000 }; // 10 comments a minute
export const FEED_PAGE = 20;
export const COMMENTS_PER_POST = 200;

/** One class (and section) a student or guardian belongs to. */
export interface Membership {
  classId: string;
  sectionId: string | null;
}

/**
 * Who the signed-in user is to the feeds:
 * - admin: every class of the school, may post and moderate everywhere;
 * - teachClassIds: classes a teacher may post to and moderate;
 * - memberships: classes (and sections) a student or guardian reads.
 */
export interface FeedAccess {
  admin: boolean;
  teachClassIds: Set<string>;
  memberships: Membership[];
}

export function canPostIn(access: FeedAccess, classId: string): boolean {
  return access.admin || access.teachClassIds.has(classId);
}

/** Moderation (pin others' posts, hide comments, delete anything) = may post in that class. */
export const canModerateIn = canPostIn;

/** A post for the whole class, or for a section the member is in. */
export function memberSees(memberships: Membership[], post: { classId: string; sectionId: string | null }): boolean {
  return memberships.some((m) => m.classId === post.classId && (post.sectionId === null || post.sectionId === m.sectionId));
}

export function canReadPost(access: FeedAccess, post: { classId: string; sectionId: string | null }): boolean {
  return canPostIn(access, post.classId) || memberSees(access.memberships, post);
}

/** Is the user a member (student/guardian) of this class at all? */
export function isMemberOf(access: FeedAccess, classId: string): boolean {
  return access.memberships.some((m) => m.classId === classId);
}

/** The member's sections in one class (null = no section assigned). */
export function memberSectionIds(memberships: Membership[], classId: string): (string | null)[] {
  return [...new Set(memberships.filter((m) => m.classId === classId).map((m) => m.sectionId))];
}

/** Short one-line preview for notifications. */
export function excerpt(body: string, max = 120): string {
  const one = body.replace(/\s+/g, ' ').trim();
  return one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`;
}

/** Matches TimetableSlot's free-text class names to Class.name. */
export function nameKey(s: string | null | undefined): string {
  return (s ?? '').trim().toLowerCase();
}
