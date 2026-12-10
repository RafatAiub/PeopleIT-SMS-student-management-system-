import { z } from 'zod';

// =============================================================================
// Shared "safe URL" zod schema — rejects `javascript:`, `data:`, `vbscript:`
// and any other non-http(s) scheme so user-supplied links can never be
// rendered/clicked as an XSS vector on the frontend.
// =============================================================================

/**
 * A zod string schema that requires a syntactically valid URL AND restricts
 * the protocol to http/https. Use in place of `z.string().url()` for any
 * field a user supplies that the frontend will later render as a link
 * (file URLs, website links, etc).
 */
export function httpUrl(message = 'Must be a valid http(s) URL') {
  return z.string().url(message).refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, { message });
}

/** T16: our own stored-file link, relative (/api/v1/files/<id>/open) or absolute. */
export const OWN_FILE_URL = /^(https?:\/\/[^/\s]+)?\/api\/v1\/files\/[A-Za-z0-9_-]{1,64}\/open$/;

export function isOwnFileUrl(value: string): boolean {
  return OWN_FILE_URL.test(value);
}

/**
 * T16: an uploaded file (`/api/v1/files/<id>/open`) OR an external http(s)
 * link (Google Drive, YouTube...). Use for every stored file/attachment URL.
 */
export function fileOrHttpUrl(message = 'Must be an uploaded file or a valid http(s) URL') {
  return z.string().trim().max(2048).refine((value) => {
    if (isOwnFileUrl(value)) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, { message });
}
