import { FileStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, ForbiddenError, NotFoundError, ValidationError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { notifySafe } from '../notifications/notifications.service';
import { loadAccess, type CdUser } from './classDiscussions.access';
import {
  COMMENT_LIMIT,
  COMMENTS_PER_POST,
  FEED_PAGE,
  POST_LIMIT,
  canModerateIn,
  canPostIn,
  canReadPost,
  excerpt,
  isMemberOf,
  memberSectionIds,
  type FeedAccess,
} from './classDiscussions.logic';
import type { CreateCommentDtoType, CreatePostDtoType, FeedQueryDtoType, UpdatePostDtoType } from './classDiscussions.dto';

// =============================================================================
// Class discussions (module class_discussions, T6 key classDiscussions).
//
// A feed per class. Posters: admins, and teachers of the class (section class
// teacher or a timetable slot in the class). Each post targets the whole
// class or one section. Readers: posters, students of the class (parents sign
// in through the student) and guardians with their own login, for posts of
// their class/section. Every query is scoped by institutionId; anything of
// another school is 404. A post a reader cannot see is 404 too.
// =============================================================================

export interface CdCtx extends CdUser {
  institutionId: string;
}

const FILES_BASE = '/api/v1/files';

async function findClass(institutionId: string, classId: string) {
  const c = await prisma.class.findFirst({
    where: { id: classId, branch: { institutionId } },
    select: { id: true, name: true, sections: { select: { id: true, name: true }, orderBy: { name: 'asc' } } },
  });
  if (!c) throw new NotFoundError('Class not found');
  return c;
}

async function findPost(ctx: CdCtx, access: FeedAccess, postId: string) {
  const post = await prisma.classPost.findFirst({ where: { id: postId, institutionId: ctx.institutionId, deletedAt: null } });
  if (!post || !canReadPost(access, post)) throw new NotFoundError('Post not found');
  return post;
}

async function findComment(ctx: CdCtx, access: FeedAccess, commentId: string) {
  const comment = await prisma.classPostComment.findFirst({
    where: { id: commentId, institutionId: ctx.institutionId, deletedAt: null },
    include: { post: true },
  });
  if (!comment || comment.post.deletedAt || !canReadPost(access, comment.post)) throw new NotFoundError('Comment not found');
  const moderator = canModerateIn(access, comment.post.classId);
  // A hidden comment is invisible to everyone but moderators.
  if (comment.hidden && !moderator) throw new NotFoundError('Comment not found');
  return { comment, moderator };
}

async function assertUnderLimit(count: Promise<number>, limit: { count: number }, message: string) {
  if ((await count) >= limit.count) throw new AppError(message, 429);
}

// ── Classes ──────────────────────────────────────────────────────────────────

/** The classes this user can open, with their sections and whether they may post. */
export async function listClasses(ctx: CdCtx) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const ids = access.admin ? undefined : [...new Set([...access.teachClassIds, ...access.memberships.map((m) => m.classId)])];
  if (ids && ids.length === 0) return [];
  const classes = await prisma.class.findMany({
    where: { branch: { institutionId: ctx.institutionId }, ...(ids ? { id: { in: ids } } : {}) },
    select: { id: true, name: true, level: true, sections: { select: { id: true, name: true }, orderBy: { name: 'asc' } } },
    orderBy: [{ level: 'asc' }, { name: 'asc' }],
  });
  return classes.map((c) => {
    const canPost = canPostIn(access, c.id);
    const mine = memberSectionIds(access.memberships, c.id);
    return {
      classId: c.id,
      name: c.name,
      canPost,
      canModerate: canModerateIn(access, c.id),
      // Members only see their own sections.
      sections: canPost ? c.sections : c.sections.filter((s) => mine.includes(s.id)),
    };
  });
}

// ── Feed ─────────────────────────────────────────────────────────────────────

type PostRow = Prisma.ClassPostGetPayload<{ include: { comments: true } }>;

async function shapePosts(ctx: CdCtx, access: FeedAccess, posts: PostRow[], sectionNames: Map<string, string>) {
  const userIds = new Set<string>();
  const fileIds = new Set<string>();
  for (const p of posts) {
    userIds.add(p.authorUserId);
    p.attachmentFileIds.forEach((f) => fileIds.add(f));
    p.comments.forEach((c) => userIds.add(c.authorUserId));
  }
  const [users, files] = await Promise.all([
    userIds.size
      ? prisma.user.findMany({
          where: { id: { in: [...userIds] }, OR: [{ institutionId: ctx.institutionId }, { role: 'SUPER_ADMIN' }] },
          select: { id: true, firstName: true, lastName: true, role: true },
        })
      : [],
    fileIds.size
      ? prisma.fileObject.findMany({
          where: { id: { in: [...fileIds] }, institutionId: ctx.institutionId, status: FileStatus.READY, purpose: 'class_post' },
          select: { id: true, originalName: true, contentType: true, size: true },
        })
      : [],
  ]);
  const userMap = new Map(users.map((u) => [u.id, { id: u.id, name: `${u.firstName} ${u.lastName}`.trim(), role: u.role }]));
  const fileMap = new Map(files.map((f) => [f.id, { ...f, url: `${FILES_BASE}/${f.id}/open` }]));
  const who = (id: string) => userMap.get(id) ?? { id, name: 'Former user', role: null };

  return posts.map((p) => {
    const moderator = canModerateIn(access, p.classId);
    const mine = p.authorUserId === ctx.userId;
    const comments = p.comments
      .filter((c) => moderator || !c.hidden)
      .map((c) => ({
        id: c.id,
        body: c.body,
        createdAt: c.createdAt,
        author: who(c.authorUserId),
        mine: c.authorUserId === ctx.userId,
        canDelete: moderator || c.authorUserId === ctx.userId,
        ...(moderator ? { hidden: c.hidden, reported: !!c.reportedAt } : {}),
      }));
    return {
      id: p.id,
      classId: p.classId,
      sectionId: p.sectionId,
      sectionName: p.sectionId ? sectionNames.get(p.sectionId) ?? null : null,
      body: p.body,
      pinned: p.pinned,
      commentsOff: p.commentsOff,
      editedAt: p.editedAt,
      createdAt: p.createdAt,
      author: who(p.authorUserId),
      attachments: p.attachmentFileIds.map((id) => fileMap.get(id)).filter(Boolean),
      comments,
      canEdit: mine || access.admin,
      canModerate: moderator,
      canDelete: mine || moderator,
    };
  });
}

export async function listPosts(ctx: CdCtx, q: FeedQueryDtoType) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const cls = await findClass(ctx.institutionId, q.classId);
  const poster = canPostIn(access, cls.id);
  if (!poster && !isMemberOf(access, cls.id)) throw new ForbiddenError('This class feed is only for its teachers and students');

  let sectionFilter: Prisma.ClassPostWhereInput;
  if (poster) {
    sectionFilter = q.sectionId ? { OR: [{ sectionId: null }, { sectionId: q.sectionId }] } : {};
  } else {
    const mine = memberSectionIds(access.memberships, cls.id).filter((s): s is string => !!s);
    sectionFilter = { OR: [{ sectionId: null }, ...(mine.length ? [{ sectionId: { in: mine } }] : [])] };
  }
  const where: Prisma.ClassPostWhereInput = { institutionId: ctx.institutionId, classId: cls.id, deletedAt: null, ...sectionFilter };
  const limit = q.limit ?? FEED_PAGE;
  const include = {
    comments: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' as const }, take: COMMENTS_PER_POST },
  };

  const [pinned, regular] = await Promise.all([
    q.before ? [] : prisma.classPost.findMany({ where: { ...where, pinned: true }, include, orderBy: { createdAt: 'desc' } }),
    prisma.classPost.findMany({
      where: { ...where, pinned: false, ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}) },
      include,
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
  ]);
  const sectionNames = new Map(cls.sections.map((s) => [s.id, s.name]));
  return {
    class: { id: cls.id, name: cls.name },
    canPost: poster,
    canModerate: canModerateIn(access, cls.id),
    posts: await shapePosts(ctx, access, [...pinned, ...regular], sectionNames),
    nextBefore: regular.length === limit ? regular[regular.length - 1].createdAt.toISOString() : null,
  };
}

// ── Posts ────────────────────────────────────────────────────────────────────

/** Files the author uploaded for a post: same school, purpose class_post, ready, not on another post. */
async function checkAttachments(ctx: CdCtx, ids: string[]): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const files = await prisma.fileObject.findMany({
    where: {
      id: { in: unique },
      institutionId: ctx.institutionId,
      purpose: 'class_post',
      status: FileStatus.READY,
      entityId: null,
      uploadedById: ctx.userId,
    },
    select: { id: true },
  });
  if (files.length !== unique.length) throw new ValidationError('An attachment is missing or was not uploaded by you');
  return unique;
}

async function notifyAudience(ctx: CdCtx, post: { id: string; classId: string; sectionId: string | null; body: string }, className: string, sectionName: string | null) {
  const students = await prisma.student.findMany({
    where: {
      institutionId: ctx.institutionId,
      status: 'ACTIVE',
      classId: post.classId,
      ...(post.sectionId ? { sectionId: post.sectionId } : {}),
    },
    select: { userId: true, guardians: { select: { guardian: { select: { userId: true } } } } },
  });
  const recipients = new Set<string>();
  for (const s of students) {
    if (s.userId) recipients.add(s.userId);
    for (const g of s.guardians) if (g.guardian?.userId) recipients.add(g.guardian.userId);
  }
  recipients.delete(ctx.userId);
  if (recipients.size === 0) return;
  const author = await prisma.user.findFirst({
    where: { id: ctx.userId, OR: [{ institutionId: ctx.institutionId }, { role: 'SUPER_ADMIN' }] },
    select: { firstName: true, lastName: true },
  });
  notifySafe({
    institutionId: ctx.institutionId,
    type: 'CLASS_POST',
    recipientUserIds: [...recipients],
    contextId: post.id,
    vars: {
      className: sectionName ? `${className} (${sectionName})` : className,
      authorName: author ? `${author.firstName} ${author.lastName}`.trim() : 'Your teacher',
      excerpt: excerpt(post.body),
    },
    data: { link: `/class-discussions?classId=${post.classId}`, postId: post.id, classId: post.classId },
  });
}

export async function createPost(ctx: CdCtx, dto: CreatePostDtoType) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const cls = await findClass(ctx.institutionId, dto.classId);
  if (!canPostIn(access, cls.id)) throw new ForbiddenError('Only the teachers of this class can post here');
  const section = dto.sectionId ? cls.sections.find((s) => s.id === dto.sectionId) : null;
  if (dto.sectionId && !section) throw new ValidationError('That section is not part of this class');

  await assertUnderLimit(
    prisma.classPost.count({
      where: { institutionId: ctx.institutionId, authorUserId: ctx.userId, createdAt: { gte: new Date(Date.now() - POST_LIMIT.windowMs) } },
    }),
    POST_LIMIT,
    'You have posted a lot in the last hour. Please wait a little.',
  );
  const fileIds = await checkAttachments(ctx, dto.attachmentFileIds ?? []);

  const post = await prisma.$transaction(async (tx) => {
    const created = await tx.classPost.create({
      data: {
        institutionId: ctx.institutionId,
        classId: cls.id,
        sectionId: section?.id ?? null,
        authorUserId: ctx.userId,
        body: dto.body,
        attachmentFileIds: fileIds,
        commentsOff: dto.commentsOff ?? false,
      },
      include: { comments: true },
    });
    if (fileIds.length) {
      // Claim the files for this post (entityId null guard: a file joins one post only).
      const claimed = await tx.fileObject.updateMany({
        where: { id: { in: fileIds }, institutionId: ctx.institutionId, entityId: null },
        data: { entityType: 'class_post', entityId: created.id },
      });
      if (claimed.count !== fileIds.length) throw new ValidationError('An attachment is already used on another post');
    }
    return created;
  });

  notifyAudience(ctx, post, cls.name, section?.name ?? null).catch((error) =>
    logger.error('Class post notification failed', { postId: post.id, error: error instanceof Error ? error.message : String(error) }),
  );
  logger.info('Class post created', { institutionId: ctx.institutionId, postId: post.id, classId: cls.id, sectionId: post.sectionId });
  const [shaped] = await shapePosts(ctx, access, [post], new Map(cls.sections.map((s) => [s.id, s.name])));
  return shaped;
}

export async function updatePost(ctx: CdCtx, postId: string, dto: UpdatePostDtoType) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const post = await findPost(ctx, access, postId);
  const mine = post.authorUserId === ctx.userId;
  const moderator = canModerateIn(access, post.classId);
  if (!moderator) throw new ForbiddenError('Only the teachers of this class can change posts');
  // Teachers of the class may pin or close comments on any post; only the author (or an admin) edits the text.
  if (dto.body !== undefined && !mine && !access.admin) throw new ForbiddenError('Only the author can edit this post');

  const updated = await prisma.classPost.update({
    where: { id: post.id },
    data: {
      ...(dto.body !== undefined && dto.body !== post.body ? { body: dto.body, editedAt: new Date() } : {}),
      ...(dto.pinned !== undefined ? { pinned: dto.pinned } : {}),
      ...(dto.commentsOff !== undefined ? { commentsOff: dto.commentsOff } : {}),
    },
    include: { comments: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' }, take: COMMENTS_PER_POST } },
  });
  const cls = await findClass(ctx.institutionId, post.classId);
  const [shaped] = await shapePosts(ctx, access, [updated], new Map(cls.sections.map((s) => [s.id, s.name])));
  return shaped;
}

export async function deletePost(ctx: CdCtx, postId: string) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const post = await findPost(ctx, access, postId);
  if (post.authorUserId !== ctx.userId && !canModerateIn(access, post.classId)) throw new ForbiddenError('You cannot delete this post');
  await prisma.classPost.updateMany({ where: { id: post.id, institutionId: ctx.institutionId }, data: { deletedAt: new Date() } });
  logger.info('Class post deleted', { institutionId: ctx.institutionId, postId: post.id, by: ctx.userId });
  return { id: post.id };
}

// ── Comments ─────────────────────────────────────────────────────────────────

export async function addComment(ctx: CdCtx, postId: string, dto: CreateCommentDtoType) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const post = await findPost(ctx, access, postId);
  if (post.commentsOff) throw new ValidationError('Comments are turned off for this post');
  await assertUnderLimit(
    prisma.classPostComment.count({
      where: { institutionId: ctx.institutionId, authorUserId: ctx.userId, createdAt: { gte: new Date(Date.now() - COMMENT_LIMIT.windowMs) } },
    }),
    COMMENT_LIMIT,
    'Too many comments in a short time. Please wait a minute.',
  );
  const c = await prisma.classPostComment.create({
    data: { institutionId: ctx.institutionId, postId: post.id, authorUserId: ctx.userId, body: dto.body },
  });
  return { id: c.id, postId: post.id, body: c.body, createdAt: c.createdAt };
}

export async function deleteComment(ctx: CdCtx, commentId: string) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const { comment, moderator } = await findComment(ctx, access, commentId);
  if (comment.authorUserId !== ctx.userId && !moderator) throw new ForbiddenError('You cannot delete this comment');
  await prisma.classPostComment.updateMany({ where: { id: comment.id, institutionId: ctx.institutionId }, data: { deletedAt: new Date() } });
  return { id: comment.id };
}

export async function hideComment(ctx: CdCtx, commentId: string, hidden: boolean) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const { comment, moderator } = await findComment(ctx, access, commentId);
  if (!moderator) throw new NotFoundError('Comment not found');
  await prisma.classPostComment.updateMany({
    where: { id: comment.id, institutionId: ctx.institutionId },
    data: { hidden, hiddenById: hidden ? ctx.userId : null },
  });
  return { id: comment.id, hidden };
}

/** Flags a comment for the class's teachers (shown as "Reported" in their feed). */
export async function reportComment(ctx: CdCtx, commentId: string) {
  const access = await loadAccess(ctx.institutionId, ctx);
  const { comment } = await findComment(ctx, access, commentId);
  if (!comment.reportedAt) {
    await prisma.classPostComment.updateMany({
      where: { id: comment.id, institutionId: ctx.institutionId, reportedAt: null },
      data: { reportedAt: new Date(), reportedByUserId: ctx.userId },
    });
  }
  return { id: comment.id, reported: true };
}
