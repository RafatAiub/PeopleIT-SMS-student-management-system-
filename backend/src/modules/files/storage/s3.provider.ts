import { Readable } from 'stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  assertSafeKey,
  StorageNotFoundError,
  StorageTooLargeError,
  type GetOptions,
  type ObjectHead,
  type PutOptions,
  type SignedGetOptions,
  type SignedPut,
  type SignedPutOptions,
  type StorageProvider,
} from './storage.types';

// =============================================================================
// T16 S3CompatibleProvider — Cloudflare R2 (default target), AWS S3,
// Backblaze B2, MinIO. Browsers upload with a presigned PUT and download with
// a presigned GET, so file bytes never pass through the API server.
// =============================================================================

export interface S3Config {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
  /** Public bucket / custom domain for PUBLIC objects, e.g. https://files.example.com */
  publicBaseUrl?: string;
}

/** RFC 6266 filename for Content-Disposition (ASCII fallback + UTF-8). */
export function contentDisposition(disposition: 'inline' | 'attachment', fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'file';
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

function isNotFound(err: unknown): boolean {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === 'NotFound' || e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404;
}

async function readAll(body: Readable | Buffer, maxBytes: number): Promise<Buffer> {
  if (Buffer.isBuffer(body)) {
    if (body.length > maxBytes) throw new StorageTooLargeError(maxBytes);
    return body;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of body) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += b.length;
    if (size > maxBytes) {
      body.destroy();
      throw new StorageTooLargeError(maxBytes);
    }
    chunks.push(b);
  }
  return Buffer.concat(chunks);
}

export class S3CompatibleProvider implements StorageProvider {
  readonly name = 's3' as const;
  readonly supportsDirectUpload = true;
  readonly client: S3Client;

  constructor(private readonly cfg: S3Config, client?: S3Client) {
    this.client =
      client ??
      new S3Client({
        region: cfg.region || 'auto',
        endpoint: cfg.endpoint || undefined,
        forcePathStyle: !!cfg.forcePathStyle,
        credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      });
  }

  async put(key: string, body: Readable | Buffer, opts: PutOptions): Promise<{ size: number }> {
    assertSafeKey(key);
    // Server-side writes are small (imports, generated files); buffer up to the cap.
    const buf = await readAll(body, opts.maxBytes ?? 1024 * 1024 * 1024);
    await this.client.send(
      new PutObjectCommand({ Bucket: this.cfg.bucket, Key: key, Body: buf, ContentType: opts.contentType, ContentLength: buf.length }),
    );
    return { size: buf.length };
  }

  async head(key: string): Promise<ObjectHead | null> {
    assertSafeKey(key);
    try {
      const out = await this.client.send(new HeadObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
      return { size: Number(out.ContentLength ?? 0), contentType: out.ContentType ?? null };
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  async getStream(key: string, opts: GetOptions = {}) {
    assertSafeKey(key);
    try {
      const out = await this.client.send(
        new GetObjectCommand({
          Bucket: this.cfg.bucket,
          Key: key,
          Range: opts.range ? `bytes=${opts.range[0]}-${opts.range[1]}` : undefined,
        }),
      );
      const body = out.Body as Readable | undefined;
      if (!body) throw new StorageNotFoundError(key);
      return { stream: body, size: Number(out.ContentLength ?? 0), contentType: out.ContentType ?? null };
    } catch (err) {
      if (isNotFound(err)) throw new StorageNotFoundError(key);
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    assertSafeKey(key);
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
  }

  async getSignedDownloadUrl(key: string, opts: SignedGetOptions): Promise<string> {
    assertSafeKey(key);
    const cmd = new GetObjectCommand({
      Bucket: this.cfg.bucket,
      Key: key,
      ResponseContentType: opts.contentType,
      ResponseContentDisposition: contentDisposition(opts.disposition, opts.fileName),
    });
    return getSignedUrl(this.client, cmd, { expiresIn: opts.expiresInSec });
  }

  async getSignedUploadUrl(key: string, opts: SignedPutOptions): Promise<SignedPut> {
    assertSafeKey(key);
    const cmd = new PutObjectCommand({ Bucket: this.cfg.bucket, Key: key, ContentType: opts.contentType, ContentLength: opts.size });
    // content-length is signed, so the bucket refuses any other size.
    const url = await getSignedUrl(this.client, cmd, {
      expiresIn: opts.expiresInSec,
      signableHeaders: new Set(['content-type', 'content-length']),
    });
    return { url, headers: { 'Content-Type': opts.contentType } };
  }

  publicUrl(key: string): string | null {
    if (!this.cfg.publicBaseUrl) return null;
    return `${this.cfg.publicBaseUrl.replace(/\/+$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }
}
