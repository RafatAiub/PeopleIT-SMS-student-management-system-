import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import type { FilePurpose } from '@/lib/files.logic';

// =============================================================================
// T16 file storage - data layer (/api/v1/files/...), typed from
// docs/features/T16-file-storage.md.
// =============================================================================

export interface FileDto {
  id: string;
  originalName: string;
  contentType: string;
  size: number;
  purpose: FilePurpose | string;
  visibility: 'PRIVATE' | 'PUBLIC';
  status: 'PENDING' | 'READY' | 'DELETED';
  /** `/api/v1/files/:id/open` - this is what gets stored in existing url columns. */
  url: string;
  createdAt: string;
  uploadedBy?: { id: string; name: string } | null;
}

export interface UploadUrlRequest {
  fileName: string;
  contentType: string;
  size: number;
  purpose: FilePurpose;
  entityType?: string;
  entityId?: string;
}

export interface UploadUrlResponse {
  fileId: string;
  method: 'PUT';
  uploadUrl: string;
  headers?: Record<string, string>;
  expiresAt?: string;
}

export interface FileUsage {
  usedBytes: number;
  fileCount: number;
  limitBytes: number | null;
}

/** Unwraps the `{ success, data }` envelope when present. */
export function unwrap<T>(body: any): T {
  return (body && typeof body === 'object' && 'data' in body ? body.data : body) as T;
}

export async function requestUploadUrl(req: UploadUrlRequest): Promise<UploadUrlResponse> {
  const res = await apiClient.post('/files/upload-url', req);
  return unwrap<UploadUrlResponse>(res.data);
}

export async function completeUpload(fileId: string): Promise<FileDto> {
  const res = await apiClient.post(`/files/${fileId}/complete`);
  return unwrap<FileDto>(res.data);
}

export async function deleteFileById(fileId: string): Promise<void> {
  await apiClient.delete(`/files/${fileId}`);
}

/** Absolute URL of the API origin ('' when the API is same-origin / relative). */
export function apiOrigin(): string {
  const base = String(apiClient.defaults.baseURL || '/api/v1');
  if (/^https?:\/\//i.test(base)) {
    try { return new URL(base).origin; } catch { return ''; }
  }
  return '';
}

/**
 * Makes a stored file URL usable in `<img src>` / `<a href>`. Our own
 * `/api/v1/files/...` paths get the API origin prefixed (matters when the
 * frontend and API live on different hosts); every other URL is untouched.
 */
export function absoluteFileUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (url.startsWith('/api/')) return `${apiOrigin()}${url}`;
  return url;
}

const KEY = ['files'] as const;

export function useFileUsage(enabled = true) {
  return useQuery({
    queryKey: [...KEY, 'usage'],
    queryFn: async () => unwrap<FileUsage>((await apiClient.get('/files/usage')).data),
    enabled,
    staleTime: 60_000,
  });
}

export function useDeleteFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteFileById,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
