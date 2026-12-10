import type { Readable } from 'stream';

// =============================================================================
// T16 storage abstraction. Business code talks to `getStorage()` (index.ts)
// and never imports a provider directly, so switching local disk ⇄ Cloudflare
// R2 / S3 / Backblaze B2 / MinIO is one env change (STORAGE_PROVIDER).
//
// Keys are always `inst/<institutionId>/...` (see files.logic.ts buildKey);
// providers treat them as opaque, but must refuse anything that could escape
// their root (`..`, absolute paths, backslashes).
// =============================================================================

export interface ObjectHead {
  size: number;
  contentType?: string | null;
}

export interface PutOptions {
  contentType: string;
  /** Abort (and remove the partial object) once more bytes than this arrive. */
  maxBytes?: number;
}

export interface GetOptions {
  /** Inclusive byte range, e.g. [0, 63] for a magic-byte sniff. */
  range?: [number, number];
}

export interface SignedGetOptions {
  expiresInSec: number;
  fileName: string;
  contentType: string;
  disposition: 'inline' | 'attachment';
}

export interface SignedPutOptions {
  expiresInSec: number;
  contentType: string;
  /** Exact byte length the client will send (signed where the provider allows). */
  size: number;
}

export interface SignedPut {
  url: string;
  headers: Record<string, string>;
}

export interface StorageProvider {
  readonly name: 'local' | 's3';
  /** True when browsers upload straight to the provider (presigned PUT). */
  readonly supportsDirectUpload: boolean;

  /** Stores a whole object. Resolves with the stored size. */
  put(key: string, body: Readable | Buffer, opts: PutOptions): Promise<{ size: number }>;
  /** Streams an object (or a byte range of it). Rejects with StorageNotFoundError. */
  getStream(key: string, opts?: GetOptions): Promise<{ stream: Readable; size: number; contentType?: string | null }>;
  /** Size/type, or null when the object does not exist. */
  head(key: string): Promise<ObjectHead | null>;
  /** Removes an object; a missing object is not an error. */
  delete(key: string): Promise<void>;
  /** Short-lived download URL, or null when downloads must stream through the API (local). */
  getSignedDownloadUrl(key: string, opts: SignedGetOptions): Promise<string | null>;
  /** Presigned upload URL, or null when uploads go through the API (local). */
  getSignedUploadUrl(key: string, opts: SignedPutOptions): Promise<SignedPut | null>;
  /** Unauthenticated URL for PUBLIC objects (e.g. R2 custom domain), or null. */
  publicUrl(key: string): string | null;
}

export class StorageNotFoundError extends Error {
  constructor(key: string) {
    super(`Stored object not found: ${key}`);
    this.name = 'StorageNotFoundError';
  }
}

export class StorageTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`File is larger than ${Math.round(maxBytes / (1024 * 1024))} MB`);
    this.name = 'StorageTooLargeError';
  }
}

/** Shared key guard: tenant-prefixed, relative, no traversal. */
export function assertSafeKey(key: string): void {
  if (
    typeof key !== 'string' ||
    !key.startsWith('inst/') ||
    key.length > 512 ||
    key.includes('..') ||
    key.includes('\\') ||
    key.includes('\0') ||
    key.startsWith('/') ||
    /\/\//.test(key)
  ) {
    throw new Error('Invalid storage key');
  }
}
