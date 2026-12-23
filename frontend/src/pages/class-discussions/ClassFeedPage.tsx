import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';
import { Button, ErrorState, PageHeader, Select, SkeletonRows } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { useAuthStore } from '@/store/authStore';
import { useT } from '@/i18n';
import { useFeed, useFeedClasses } from './classDiscussions.api';
import { PostCard } from './PostCard';
import { PostComposer } from './PostComposer';

// =============================================================================
// Communication → Class discussions (/class-discussions). One feed per class.
// Teachers pick one of the classes they teach (admins: any class), post to
// the whole class or a section, and moderate. Students (and parents, who sign
// in with the student's login) see their own class: "My class".
// =============================================================================

const ClassFeedPage: React.FC = () => {
  const t = useT();
  const role = useAuthStore((s) => s.user?.role);
  const isMember = role === 'STUDENT' || role === 'GUARDIAN';
  const [params, setParams] = useSearchParams();
  const classes = useFeedClasses();
  const list = classes.data ?? [];

  const wanted = params.get('classId');
  const cls = list.find((c) => c.classId === wanted) ?? list[0] ?? null;
  const sectionParam = params.get('sectionId');
  const sectionId = cls?.canPost && sectionParam && cls.sections.some((s) => s.id === sectionParam) ? sectionParam : null;
  const feed = useFeed(cls?.classId ?? null, sectionId);
  const pages = feed.data?.pages ?? [];
  const posts = pages.flatMap((p) => p.posts);

  const choose = (next: { classId?: string; sectionId?: string | null }) => {
    const p = new URLSearchParams(params);
    if (next.classId !== undefined) {
      p.set('classId', next.classId);
      p.delete('sectionId');
    }
    if (next.sectionId !== undefined) {
      if (next.sectionId) p.set('sectionId', next.sectionId);
      else p.delete('sectionId');
    }
    setParams(p, { replace: true });
  };

  const title = isMember ? t('My class') : t('Class discussions');
  const description = isMember
    ? t('Posts from your class teachers. Comments show your name with a "Student account" label.')
    : t('Post notes, homework and reminders to a class or one section. Students and parents read and comment.');

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader title={title} description={description} />

      {classes.isLoading ? (
        <SkeletonRows rows={4} />
      ) : classes.isError ? (
        <ErrorState onRetry={() => classes.refetch()} />
      ) : !cls ? (
        <EmptyState
          icon={<MessagesSquare className="w-6 h-6" />}
          title={isMember ? t('No class yet') : t('No classes to show')}
          description={isMember ? t('Your class feed appears once the school places you in a class.') : t('You can post in classes where you are the class teacher or have periods in the timetable.')}
        />
      ) : (
        <>
          {(list.length > 1 || (cls.canPost && cls.sections.length > 0)) && (
            <div className="flex flex-col sm:flex-row gap-3">
              {list.length > 1 && (
                <Select
                  label={t('Class')}
                  value={cls.classId}
                  onChange={(e) => choose({ classId: e.target.value })}
                  containerClassName="sm:w-60"
                  options={list.map((c) => ({ value: c.classId, label: c.name }))}
                />
              )}
              {cls.canPost && cls.sections.length > 0 && (
                <Select
                  label={t('Show')}
                  value={sectionId ?? ''}
                  onChange={(e) => choose({ sectionId: e.target.value || null })}
                  containerClassName="sm:w-60"
                  options={[{ value: '', label: t('All posts') }, ...cls.sections.map((s) => ({ value: s.id, label: t('Whole class + section {name}', { name: s.name }) }))]}
                />
              )}
            </div>
          )}

          {cls.canPost && <PostComposer cls={cls} defaultSectionId={sectionId} />}

          {feed.isLoading ? (
            <SkeletonRows rows={4} />
          ) : feed.isError ? (
            <ErrorState onRetry={() => feed.refetch()} />
          ) : posts.length === 0 ? (
            <EmptyState
              icon={<MessagesSquare className="w-6 h-6" />}
              title={t('No posts yet')}
              description={cls.canPost ? t('Write the first post above. Students in the class get a notification.') : t('Posts from your teachers will show here.')}
            />
          ) : (
            <div className="space-y-4">
              {posts.map((p) => <PostCard key={p.id} post={p} />)}
              {feed.hasNextPage && (
                <div className="flex justify-center">
                  <Button variant="secondary" isLoading={feed.isFetchingNextPage} onClick={() => feed.fetchNextPage()}>{t('Show older posts')}</Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ClassFeedPage;
