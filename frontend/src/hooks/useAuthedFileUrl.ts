import { useEffect, useState } from 'react';
import apiClient from '@/api/client';
import { absoluteFileUrl, unwrap } from '@/api/files.api';
import { fileIdFromUrl, isOwnFileUrl } from '@/lib/files.logic';

/**
 * The API authenticates with a Bearer header, which `<img>` / `<a>` cannot
 * send. PRIVATE files (`/api/v1/files/:id/open`) are resolved in two steps:
 * 1) GET /files/:id/open with the auth header and `Accept: application/json`
 *    returns a short-lived signed URL (presigned R2 or signed local /raw?token=);
 * 2) that URL is used directly, WITHOUT the Authorization header.
 * The signed URL is cached until `expiresAt` minus 30 s. PUBLIC files and
 * anything that is not one of our file URLs need no resolving.
 */
interface Signed { url: string; expiresAt: number }
const SKEW_MS = 30_000;
const cache = new Map<string, Promise<Signed>>();

function fetchSigned(id: string): Promise<Signed> {
  const hit = cache.get(id);
  if (hit) return hit;
  const p: Promise<Signed> = apiClient
    .get(`/files/${id}/open`, { headers: { Accept: 'application/json' } })
    .then((r) => {
      const d = unwrap<{ url: string; expiresAt?: string }>(r.data);
      const exp = d.expiresAt ? Date.parse(d.expiresAt) : Date.now() + 4 * 60_000;
      const signed = { url: absoluteFileUrl(d.url), expiresAt: Number.isFinite(exp) ? exp : Date.now() + 4 * 60_000 };
      // Drop the entry once it is within 30 s of expiry so the next use refetches.
      setTimeout(() => { if (cache.get(id) === p) cache.delete(id); }, Math.max(0, signed.expiresAt - SKEW_MS - Date.now()));
      return signed;
    });
  p.catch(() => { if (cache.get(id) === p) cache.delete(id); });
  cache.set(id, p);
  return p;
}

/** Open (or download: the server sets Content-Disposition) a private file in a new tab. */
export async function openPrivateFile(url: string, _download = false): Promise<void> {
  const id = fileIdFromUrl(url);
  if (!id || !isOwnFileUrl(url)) { window.open(absoluteFileUrl(url), '_blank', 'noopener'); return; }
  const { url: signed } = await fetchSigned(id);
  const a = document.createElement('a');
  a.href = signed;
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function useAuthedFileUrl(url: string | null | undefined, opts?: { isPublic?: boolean }): { src: string; loading: boolean; failed: boolean } {
  const own = isOwnFileUrl(url);
  const isPublic = !!opts?.isPublic;
  const [state, setState] = useState<{ src: string; loading: boolean; failed: boolean }>({
    src: !url ? '' : own && !isPublic ? '' : absoluteFileUrl(url),
    loading: own && !isPublic,
    failed: false,
  });

  useEffect(() => {
    if (!url) { setState({ src: '', loading: false, failed: false }); return; }
    if (!own || isPublic) { setState({ src: absoluteFileUrl(url), loading: false, failed: false }); return; }
    let alive = true;
    setState({ src: '', loading: true, failed: false });
    fetchSigned(fileIdFromUrl(url)!)
      .then((s) => alive && setState({ src: s.url, loading: false, failed: false }))
      .catch(() => alive && setState({ src: '', loading: false, failed: true }));
    return () => { alive = false; };
  }, [url, own, isPublic]);

  return state;
}
