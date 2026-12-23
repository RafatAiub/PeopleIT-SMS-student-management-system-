import React from 'react';
import toast from 'react-hot-toast';
import { Paperclip, X } from 'lucide-react';
import { Button, Card, Checkbox, Select, Textarea } from '@/components/ui';
import { useFileUpload } from '@/hooks/useFileUpload';
import type { FileDto } from '@/api/files.api';
import { useT } from '@/i18n';
import { MAX_ATTACHMENTS, POST_MAX, apiMessage, useCreatePost, type FeedClass } from './classDiscussions.api';

// =============================================================================
// Class discussions → the composer a teacher (or admin) uses to post to the
// whole class or one section, with up to 5 attachments (T16 purpose
// class_post) and an optional "comments off".
// =============================================================================

interface Props {
  cls: FeedClass;
  /** The section the feed is filtered to, used as the default target. */
  defaultSectionId: string | null;
}

export const PostComposer: React.FC<Props> = ({ cls, defaultSectionId }) => {
  const t = useT();
  const [body, setBody] = React.useState('');
  const [sectionId, setSectionId] = React.useState<string>(defaultSectionId ?? '');
  const [commentsOff, setCommentsOff] = React.useState(false);
  const [files, setFiles] = React.useState<FileDto[]>([]);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const uploader = useFileUpload({ purpose: 'class_post' });
  const create = useCreatePost();

  React.useEffect(() => setSectionId(defaultSectionId ?? ''), [defaultSectionId, cls.classId]);

  const trimmed = body.trim();
  const tooLong = trimmed.length > POST_MAX;
  const busy = create.isPending || uploader.status === 'uploading';

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = '';
    for (const f of chosen) {
      if (files.length >= MAX_ATTACHMENTS) {
        toast.error(t('Up to {n} files per post.', { n: MAX_ATTACHMENTS }));
        break;
      }
      try {
        const dto = await uploader.upload(f);
        setFiles((cur) => (cur.length < MAX_ATTACHMENTS ? [...cur, dto] : cur));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('Upload failed.'));
      }
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || tooLong) return;
    create.mutate(
      { classId: cls.classId, sectionId: sectionId || null, body: trimmed, attachmentFileIds: files.map((f) => f.id), commentsOff },
      {
        onSuccess: () => {
          toast.success(t('Posted. The class has been told.'));
          setBody('');
          setFiles([]);
          setCommentsOff(false);
        },
        onError: (err) => toast.error(apiMessage(err, t('Could not post. Try again.'))),
      },
    );
  };

  return (
    <Card className="p-4">
      <form onSubmit={submit} className="space-y-3">
        <Textarea
          label={t('Post to {name}', { name: cls.name })}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={POST_MAX + 200}
          placeholder={t('Homework, a reminder, a note for the class…')}
          error={tooLong ? t('At most {n} characters', { n: POST_MAX }) : undefined}
          helperText={`${trimmed.length}/${POST_MAX}`}
        />

        {files.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {files.map((f) => (
              <li key={f.id} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/10 px-3 py-1 text-sm">
                <Paperclip className="w-3.5 h-3.5" aria-hidden />
                <span className="max-w-[14rem] truncate">{f.originalName}</span>
                <button
                  type="button"
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  onClick={() => setFiles((cur) => cur.filter((x) => x.id !== f.id))}
                  aria-label={t('Remove {name}', { name: f.originalName })}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          {cls.sections.length > 0 && (
            <Select
              label={t('Who sees it')}
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              containerClassName="sm:w-56"
              options={[{ value: '', label: t('Whole class') }, ...cls.sections.map((s) => ({ value: s.id, label: t('Section {name} only', { name: s.name }) }))]}
            />
          )}
          <div className="sm:pb-2">
            <Checkbox label={t('Turn comments off')} checked={commentsOff} onChange={(e) => setCommentsOff(e.target.checked)} />
          </div>
          <div className="flex gap-2 sm:ml-auto">
            <input ref={fileInput} type="file" multiple className="hidden" onChange={pick} />
            <Button
              type="button"
              variant="secondary"
              leftIcon={<Paperclip className="w-4 h-4" />}
              onClick={() => fileInput.current?.click()}
              disabled={busy || files.length >= MAX_ATTACHMENTS}
              isLoading={uploader.status === 'uploading'}
            >
              {uploader.status === 'uploading' ? `${uploader.progress}%` : t('Attach')}
            </Button>
            <Button type="submit" variant="brand" isLoading={create.isPending} disabled={busy || !trimmed || tooLong}>
              {t('Post')}
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
};

export default PostComposer;
