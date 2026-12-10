import { useQueries } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { unwrap, type FileDto } from '@/api/files.api';

/** FileDto for each stored FileObject id (file / image properties). Missing files are skipped. */
export function usePropertyFiles(ids: string[]): { files: FileDto[]; loading: boolean } {
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['files', 'one', id],
      staleTime: 5 * 60 * 1000,
      retry: false,
      queryFn: async () => unwrap<FileDto>((await apiClient.get(`/files/${id}`)).data),
    })),
  });
  return {
    files: results.map((r) => r.data).filter((f): f is FileDto => !!f),
    loading: results.some((r) => r.isLoading),
  };
}

export const fileOpenUrl = (id: string) => `/api/v1/files/${id}/open`;

export function idsOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((x): x is string => typeof x === 'string');
  return typeof value === 'string' && value ? [value] : [];
}
