import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useModuleEnabled } from '@/hooks/useModules';

// =============================================================================
// Class discussions — data layer (/api/v1/class-discussions/...).
// Queries are off while the class_discussions module is off.
// =============================================================================

const KEY = ['class-discussions'] as const;
const BASE = '/class-discussions';

export const POST_MAX = 5000;
export const COMMENT_MAX = 1000;
export const MAX_ATTACHMENTS = 5;

export interface FeedClass {
  classId: string;
  name: string;
  canPost: boolean;
  canModerate: boolean;
  sections: { id: string; name: string }[];
}

export interface Person {
  id: string;
  name: string;
  role: string | null;
}

export interface Attachment {
  id: string;
  originalName: string;
  contentType: string;
  size: number;
  url: string;
}

export interface PostComment {
  id: string;
  body: string;
  createdAt: string;
  author: Person;
  mine: boolean;
  canDelete: boolean;
  /** Moderators only. */
  hidden?: boolean;
  reported?: boolean;
}

export interface ClassPost {
  id: string;
  classId: string;
  sectionId: string | null;
  sectionName: string | null;
  body: string;
  pinned: boolean;
  commentsOff: boolean;
  editedAt: string | null;
  createdAt: string;
  author: Person;
  attachments: Attachment[];
  comments: PostComment[];
  canEdit: boolean;
  canModerate: boolean;
  canDelete: boolean;
}

export interface FeedPage {
  class: { id: string; name: string };
  canPost: boolean;
  canModerate: boolean;
  posts: ClassPost[];
  nextBefore: string | null;
}

export interface NewPost {
  classId: string;
  sectionId?: string | null;
  body: string;
  attachmentFileIds?: string[];
  commentsOff?: boolean;
}

export function apiMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string } } } | undefined;
  return e?.response?.data?.message || fallback;
}

async function send<T = unknown>(method: 'post' | 'patch' | 'delete', url: string, body?: unknown): Promise<T> {
  const full = `${BASE}${url}`;
  const { data } = method === 'delete' ? await apiClient.delete(full) : await apiClient[method](full, body ?? {});
  return data?.data as T;
}

function useInvalidating<TVars, TResult = unknown>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}

/* -- queries ---------------------------------------------------------------- */

export const useFeedClasses = () => {
  const on = useModuleEnabled('class_discussions');
  return useQuery({
    queryKey: [...KEY, 'classes'],
    enabled: on,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await apiClient.get(`${BASE}/classes`);
      return (data?.data ?? []) as FeedClass[];
    },
  });
};

export const useFeed = (classId: string | null, sectionId: string | null) => {
  const on = useModuleEnabled('class_discussions');
  return useInfiniteQuery({
    queryKey: [...KEY, 'feed', classId, sectionId ?? 'all'],
    enabled: on && !!classId,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const { data } = await apiClient.get(`${BASE}/posts`, {
        params: { classId, ...(sectionId ? { sectionId } : {}), ...(pageParam ? { before: pageParam } : {}) },
      });
      return data?.data as FeedPage;
    },
    getNextPageParam: (last) => last?.nextBefore ?? null,
  });
};

/* -- mutations -------------------------------------------------------------- */

export const useCreatePost = () => useInvalidating((input: NewPost) => send<ClassPost>('post', '/posts', input));
export const useUpdatePost = () =>
  useInvalidating(({ id, ...patch }: { id: string; body?: string; pinned?: boolean; commentsOff?: boolean }) => send<ClassPost>('patch', `/posts/${id}`, patch));
export const useDeletePost = () => useInvalidating((id: string) => send('delete', `/posts/${id}`));
export const useAddComment = () => useInvalidating(({ postId, body }: { postId: string; body: string }) => send('post', `/posts/${postId}/comments`, { body }));
export const useDeleteComment = () => useInvalidating((id: string) => send('delete', `/comments/${id}`));
export const useHideComment = () => useInvalidating(({ id, hidden }: { id: string; hidden: boolean }) => send('post', `/comments/${id}/hide`, { hidden }));
export const useReportComment = () => useInvalidating((id: string) => send('post', `/comments/${id}/report`));
