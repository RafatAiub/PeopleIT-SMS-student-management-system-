import React from 'react';
import toast from 'react-hot-toast';
import { EyeOff, Flag, MessageSquareOff, MoreHorizontal, Paperclip, Pin, PinOff, Trash2, Eye, MessageSquare, Pencil } from 'lucide-react';
import { Badge, Button, Card, Dropdown, Textarea } from '@/components/ui';
import { getSignedFileUrl } from '@/api/files.api';
import { formatDate, useT } from '@/i18n';
import {
  COMMENT_MAX,
  POST_MAX,
  apiMessage,
  useAddComment,
  useDeleteComment,
  useDeletePost,
  useHideComment,
  useReportComment,
  useUpdatePost,
  type ClassPost,
  type Person,
  type PostComment,
} from './classDiscussions.api';

// =============================================================================
// Class discussions → one post: text, attachments, comments, and the
// teacher's tools (pin, comments on/off, edit, delete, hide comments).
// Students' comments carry a small "Student account" label: parents sign in
// with the student's login, so the app cannot tell who wrote it.
// =============================================================================

const ROLE_LABEL: Record<string, string> = {
  STUDENT: 'Student account',
  GUARDIAN: 'Parent',
  TEACHER: 'Teacher',
  ADMIN: 'Admin',
  SUPER_ADMIN: 'Admin',
};

const Who: React.FC<{ person: Person; at: string; edited?: boolean }> = ({ person, at, edited }) => {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
      <span className="font-semibold text-slate-900 dark:text-white">{person.name}</span>
      {person.role && ROLE_LABEL[person.role] && (
        <span className="text-xs rounded-full bg-slate-100 dark:bg-white/10 px-2 py-0.5 text-slate-600 dark:text-slate-300">{t(ROLE_LABEL[person.role])}</span>
      )}
      <span className="text-xs text-slate-500 tabular-nums">{formatDate(at, true)}</span>
      {edited && <span className="text-xs text-slate-500">· {t('edited')}</span>}
    </div>
  );
};

const CommentRow: React.FC<{ c: PostComment; moderator: boolean }> = ({ c, moderator }) => {
  const t = useT();
  const del = useDeleteComment();
  const hide = useHideComment();
  const report = useReportComment();
  const fail = (fallback: string) => (e: unknown) => toast.error(apiMessage(e, t(fallback)));

  return (
    <li className={`py-2 ${c.hidden ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <Who person={c.author} at={c.createdAt} />
          <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">{c.body}</p>
          <div className="flex flex-wrap gap-1.5">
            {c.hidden && <Badge variant="neutral">{t('Hidden from students')}</Badge>}
            {c.reported && <Badge variant="warning">{t('Reported')}</Badge>}
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          {moderator && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={c.hidden ? t('Show to students') : t('Hide from students')}
              title={c.hidden ? t('Show to students') : t('Hide from students')}
              onClick={() => hide.mutate({ id: c.id, hidden: !c.hidden }, { onError: fail('Could not change the comment.') })}
            >
              {c.hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </Button>
          )}
          {!c.mine && !moderator && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t('Report to the teacher')}
              title={t('Report to the teacher')}
              onClick={() => report.mutate(c.id, { onSuccess: () => toast.success(t('Reported to the teacher')), onError: fail('Could not report the comment.') })}
            >
              <Flag className="w-4 h-4" />
            </Button>
          )}
          {c.canDelete && (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t('Delete comment')}
              title={t('Delete comment')}
              onClick={() => window.confirm(t('Delete this comment?')) && del.mutate(c.id, { onError: fail('Could not delete the comment.') })}
            >
              <Trash2 className="w-4 h-4 text-red-600" />
            </Button>
          )}
        </div>
      </div>
    </li>
  );
};

export const PostCard: React.FC<{ post: ClassPost }> = ({ post }) => {
  const t = useT();
  const update = useUpdatePost();
  const del = useDeletePost();
  const add = useAddComment();
  const [comment, setComment] = React.useState('');
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(post.body);
  const fail = (fallback: string) => (e: unknown) => toast.error(apiMessage(e, t(fallback)));

  const open = async (id: string) => {
    try {
      window.open(await getSignedFileUrl(id), '_blank', 'noopener');
    } catch (e) {
      fail('Could not open the file.')(e);
    }
  };

  const menu = [
    ...(post.canModerate
      ? [
          {
            id: 'pin',
            label: post.pinned ? t('Unpin') : t('Pin to top'),
            icon: post.pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />,
            onSelect: () => update.mutate({ id: post.id, pinned: !post.pinned }, { onError: fail('Could not change the post.') }),
          },
          {
            id: 'comments',
            label: post.commentsOff ? t('Turn comments on') : t('Turn comments off'),
            icon: post.commentsOff ? <MessageSquare className="w-4 h-4" /> : <MessageSquareOff className="w-4 h-4" />,
            onSelect: () => update.mutate({ id: post.id, commentsOff: !post.commentsOff }, { onError: fail('Could not change the post.') }),
          },
        ]
      : []),
    ...(post.canEdit ? [{ id: 'edit', label: t('Edit'), icon: <Pencil className="w-4 h-4" />, onSelect: () => { setDraft(post.body); setEditing(true); } }] : []),
    ...(post.canDelete
      ? [{
          id: 'delete',
          label: t('Delete post'),
          icon: <Trash2 className="w-4 h-4" />,
          danger: true,
          onSelect: () => { if (window.confirm(t('Delete this post and its comments?'))) del.mutate(post.id, { onSuccess: () => toast.success(t('Post deleted')), onError: fail('Could not delete the post.') }); },
        }]
      : []),
  ];

  const sendComment = (e: React.FormEvent) => {
    e.preventDefault();
    const body = comment.trim();
    if (!body) return;
    add.mutate({ postId: post.id, body }, { onSuccess: () => setComment(''), onError: fail('Could not add the comment.') });
  };

  const saveEdit = () => {
    const body = draft.trim();
    if (!body || body.length > POST_MAX) return;
    update.mutate({ id: post.id, body }, { onSuccess: () => setEditing(false), onError: fail('Could not save the post.') });
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <Who person={post.author} at={post.createdAt} edited={!!post.editedAt} />
          <div className="flex flex-wrap gap-1.5">
            {post.pinned && <Badge variant="primary"><Pin className="w-3 h-3 inline mr-1" aria-hidden />{t('Pinned')}</Badge>}
            <Badge variant="neutral">{post.sectionName ? t('Section {name}', { name: post.sectionName }) : t('Whole class')}</Badge>
            {post.commentsOff && <Badge variant="neutral">{t('Comments off')}</Badge>}
          </div>
        </div>
        {menu.length > 0 && (
          <Dropdown
            trigger={(props) => <Button {...props} size="icon-sm" variant="ghost" aria-label={t('Post options')}><MoreHorizontal className="w-4 h-4" /></Button>}
            sections={[{ items: menu }]}
          />
        )}
      </div>

      {editing ? (
        <div className="space-y-2">
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} maxLength={POST_MAX + 200} helperText={`${draft.trim().length}/${POST_MAX}`} aria-label={t('Edit post')} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setEditing(false)}>{t('Cancel')}</Button>
            <Button size="sm" isLoading={update.isPending} disabled={!draft.trim() || draft.trim().length > POST_MAX} onClick={saveEdit}>{t('Save')}</Button>
          </div>
        </div>
      ) : (
        <p className="text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">{post.body}</p>
      )}

      {post.attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {post.attachments.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => open(a.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/10 px-3 py-1 text-sm hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <Paperclip className="w-3.5 h-3.5" aria-hidden />
                <span className="max-w-[16rem] truncate">{a.originalName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-slate-100 dark:border-white/6 pt-2">
        {post.comments.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-white/6">
            {post.comments.map((c) => <CommentRow key={c.id} c={c} moderator={post.canModerate} />)}
          </ul>
        )}
        {post.commentsOff ? (
          <p className="text-sm text-slate-500 pt-1">{t('Comments are turned off for this post.')}</p>
        ) : (
          <form onSubmit={sendComment} className="flex items-end gap-2 pt-2">
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={1}
              maxLength={COMMENT_MAX}
              placeholder={t('Write a comment…')}
              aria-label={t('Write a comment…')}
              containerClassName="flex-1"
            />
            <Button type="submit" size="sm" variant="secondary" isLoading={add.isPending} disabled={!comment.trim()}>{t('Comment')}</Button>
          </form>
        )}
      </div>
    </Card>
  );
};

export default PostCard;
