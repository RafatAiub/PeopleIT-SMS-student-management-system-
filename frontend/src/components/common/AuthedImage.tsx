import React from 'react';
import { useAuthedFileUrl } from '@/hooks/useAuthedFileUrl';

interface Props extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | null | undefined;
  /** PUBLIC file (website, logo, event): use the direct URL, no blob fetch. */
  isPublic?: boolean;
  /** Rendered when there is no src or it failed to load. */
  fallback?: React.ReactNode;
}

/**
 * `<img>` that also works for PRIVATE `/api/v1/files/:id/open` URLs (fetched
 * with the auth header as a blob). Old base64 / external URLs pass straight through.
 */
export default function AuthedImage({ src, isPublic, fallback = null, alt = '', ...rest }: Props) {
  const { src: resolved, loading, failed } = useAuthedFileUrl(src, { isPublic });
  if (!src || failed) return <>{fallback}</>;
  if (loading || !resolved) {
    return <span aria-hidden className={`${rest.className || ''} inline-block animate-pulse bg-slate-200 dark:bg-white/10`} style={rest.style} />;
  }
  return <img {...rest} src={resolved} alt={alt} onError={(e) => { rest.onError?.(e); }} />;
}
