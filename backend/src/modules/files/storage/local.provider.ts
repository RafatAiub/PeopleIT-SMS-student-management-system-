import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import {
  assertSafeKey,
  StorageNotFoundError,
  StorageTooLargeError,
  type GetOptions,
  type ObjectHead,
  type PutOptions,
  type StorageProvider,
} from './storage.types';

// =============================================================================
// T16 LocalProvider — files on this machine's disk under STORAGE_LOCAL_PATH.
// Default for development and single-server installs. Uploads and downloads
// stream through the API (no presigned URLs); the service signs its own
// short-lived /files/:id/raw links instead. Content type is kept in a small
// `<file>.meta.json` sidecar so HEAD works like S3.
// =============================================================================

export class LocalProvider implements StorageProvider {
  readonly name = 'local' as const;
  readonly supportsDirectUpload = false;
  private readonly root: string;

  constructor(rootDir: string) {
    this.root = path.resolve(rootDir);
  }

  /** Absolute path of a key, guaranteed to stay inside the root. */
  pathOf(key: string): string {
    assertSafeKey(key);
    const full = path.resolve(this.root, ...key.split('/'));
    if (!full.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, body: Readable | Buffer, opts: PutOptions): Promise<{ size: number }> {
    const target = this.pathOf(key);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    const tmp = `${target}.${crypto.randomBytes(6).toString('hex')}.part`;
    let size = 0;
    const max = opts.maxBytes ?? Number.POSITIVE_INFINITY;
    const counter = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        size += chunk.length;
        if (size > max) cb(new StorageTooLargeError(max));
        else cb(null, chunk);
      },
    });
    const source = Buffer.isBuffer(body) ? Readable.from([body]) : body;
    try {
      await pipeline(source, counter, fs.createWriteStream(tmp, { flags: 'wx' }));
      await fsp.rename(tmp, target);
      await fsp.writeFile(`${target}.meta.json`, JSON.stringify({ contentType: opts.contentType, size }));
    } catch (err) {
      await fsp.rm(tmp, { force: true }).catch(() => undefined);
      throw err;
    }
    return { size };
  }

  async head(key: string): Promise<ObjectHead | null> {
    const target = this.pathOf(key);
    try {
      const st = await fsp.stat(target);
      if (!st.isFile()) return null;
      let contentType: string | null = null;
      try {
        contentType = JSON.parse(await fsp.readFile(`${target}.meta.json`, 'utf8')).contentType ?? null;
      } catch {
        contentType = null;
      }
      return { size: st.size, contentType };
    } catch {
      return null;
    }
  }

  async getStream(key: string, opts: GetOptions = {}) {
    const h = await this.head(key);
    if (!h) throw new StorageNotFoundError(key);
    const target = this.pathOf(key);
    const stream = opts.range
      ? fs.createReadStream(target, { start: opts.range[0], end: Math.min(opts.range[1], Math.max(0, h.size - 1)) })
      : fs.createReadStream(target);
    return { stream, size: h.size, contentType: h.contentType };
  }

  async delete(key: string): Promise<void> {
    const target = this.pathOf(key);
    await fsp.rm(target, { force: true });
    await fsp.rm(`${target}.meta.json`, { force: true });
  }

  async getSignedDownloadUrl(): Promise<string | null> {
    return null;
  }

  async getSignedUploadUrl(): Promise<null> {
    return null;
  }

  publicUrl(): string | null {
    return null;
  }
}
