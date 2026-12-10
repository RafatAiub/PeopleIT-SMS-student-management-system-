import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { completeUpload, apiOrigin, requestUploadUrl, type FileDto } from '@/api/files.api';
import { validateFile, FILE_ERROR_TEXT, type FilePurpose } from '@/lib/files.logic';
import { compressImageForUpload } from '@/lib/imageCompress';
import { translate } from '@/i18n';

export type UploadStatus = 'idle' | 'uploading' | 'done' | 'error';

export interface UploadOptions {
  purpose: FilePurpose;
  entityType?: string;
  entityId?: string;
  category?: string;
}

class UploadCancelled extends Error {}

export function isUploadCancelled(e: unknown): boolean {
  return e instanceof UploadCancelled;
}

/** Headers the browser sets itself - never copy them from the response. */
const FORBIDDEN_HEADERS = new Set(['content-length', 'host', 'connection']);

/** Same-origin-as-API targets get our auth header; presigned external URLs must NOT. */
export function isOwnApiTarget(uploadUrl: string): boolean {
  if (uploadUrl.startsWith('/')) return true;
  const origin = apiOrigin() || (typeof window !== 'undefined' ? window.location.origin : '');
  try { return new URL(uploadUrl).origin === origin; } catch { return false; }
}

function resolveTarget(uploadUrl: string): string {
  return uploadUrl.startsWith('/') ? `${apiOrigin()}${uploadUrl}` : uploadUrl;
}

const NETWORK_FAIL = 'Upload failed. Check your connection and try again.';

function errorMessage(err: any): string {
  if (err?.code && err?.message) return err.message; // our own coded errors
  const status = err?.response?.status;
  const server = err?.response?.data?.message;
  if (status === 413) return translate(FILE_ERROR_TEXT.too_large);
  if (typeof server === 'string' && server) return server;
  if (err?.message && err.message !== 'Network Error') return err.message;
  return translate(NETWORK_FAIL);
}

export interface UploadControl {
  onProgress?: (pct: number) => void;
  /** Receives the XHR so the caller can abort it. */
  onXhr?: (xhr: XMLHttpRequest | null) => void;
  isCancelled?: () => boolean;
  /** Called when an image was compressed before upload (sizes in bytes). */
  onCompressed?: (fromBytes: number, toBytes: number) => void;
}

/**
 * upload-url -> XHR PUT (progress events) -> complete. Plain async function
 * for callers that are not React components (e.g. the admission wizard).
 * Throws an Error whose message is already translated.
 */
export async function uploadFile(original: File, opts: UploadOptions, ctl: UploadControl = {}): Promise<FileDto> {
  // Type check on the original; size check on what is actually sent (images are
  // compressed in the browser first, so a 30 MB photo may still fit).
  const badType = validateFile(original, Number.MAX_SAFE_INTEGER);
  if (badType) throw Object.assign(new Error(translate(FILE_ERROR_TEXT[badType])), { code: badType });
  const shrunk = await compressImageForUpload(original, opts.purpose);
  const file = shrunk.file;
  if (shrunk.compressed) ctl.onCompressed?.(shrunk.originalSize, file.size);
  const bad = validateFile(file);
  if (bad) throw Object.assign(new Error(translate(FILE_ERROR_TEXT[bad])), { code: bad });
  try {
    const target = await requestUploadUrl({
      fileName: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
      purpose: opts.purpose,
      entityType: opts.entityType,
      entityId: opts.entityId,
      category: opts.category,
    });
    if (ctl.isCancelled?.()) throw new UploadCancelled();

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      ctl.onXhr?.(xhr);
      xhr.open(target.method || 'PUT', resolveTarget(target.uploadUrl));
      for (const [k, v] of Object.entries(target.headers || {})) {
        if (!FORBIDDEN_HEADERS.has(k.toLowerCase())) xhr.setRequestHeader(k, v);
      }
      if (isOwnApiTarget(target.uploadUrl)) {
        const token = useAuthStore.getState().accessToken;
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) ctl.onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(Object.assign(new Error(translate(xhr.status === 413 ? FILE_ERROR_TEXT.too_large : NETWORK_FAIL)), { code: `http_${xhr.status}` })));
      xhr.onerror = () => reject(Object.assign(new Error(translate(NETWORK_FAIL)), { code: 'network' }));
      xhr.onabort = () => reject(new UploadCancelled());
      xhr.send(file);
    });
    ctl.onXhr?.(null);
    return await completeUpload(target.fileId);
  } catch (err: any) {
    ctl.onXhr?.(null);
    if (err instanceof UploadCancelled || ctl.isCancelled?.()) throw new UploadCancelled(translate('Upload cancelled'));
    throw Object.assign(new Error(errorMessage(err)), { code: err?.code || 'upload_failed' });
  }
}

/** Hook wrapper: `{ upload, progress, status, error, cancel }`. */
export function useFileUpload(opts: UploadOptions) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<{ from: number; to: number } | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const cancelledRef = useRef(false);
  const mounted = useRef(true);
  // React StrictMode runs cleanup then re-runs this effect. Reset both flags on (re)mount,
  // or an upload started on the first mount is treated as cancelled and silently dropped.
  useEffect(() => {
    mounted.current = true;
    cancelledRef.current = false;
    return () => { mounted.current = false; cancelledRef.current = true; xhrRef.current?.abort(); };
  }, []);
  const safe = useCallback((fn: () => void) => { if (mounted.current) fn(); }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    xhrRef.current?.abort();
  }, []);

  const upload = useCallback(async (file: File): Promise<FileDto> => {
    cancelledRef.current = false;
    safe(() => { setStatus('uploading'); setProgress(0); setError(null); setSaving(null); });
    try {
      const dto = await uploadFile(file, opts, {
        onProgress: (p) => safe(() => setProgress(p)),
        onXhr: (x) => { xhrRef.current = x; },
        isCancelled: () => cancelledRef.current,
        onCompressed: (from, to) => safe(() => setSaving({ from, to })),
      });
      safe(() => { setProgress(100); setStatus('done'); });
      return dto;
    } catch (err: any) {
      if (isUploadCancelled(err)) safe(() => { setStatus('idle'); setProgress(0); setError(null); });
      else safe(() => { setStatus('error'); setError(err.message); });
      throw err;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.purpose, opts.entityType, opts.entityId, opts.category, safe]);

  return { upload, progress, status, error, cancel, saving };
}
