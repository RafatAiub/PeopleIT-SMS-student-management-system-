import { compressCore } from './imageCompress.core';
import { compressionPlan, keepCompressed, renameForType, type CompressionPlan } from './files.logic';

// =============================================================================
// T16 client-side image compression, run BEFORE /files/upload-url so the size
// the server checks (and R2 stores) is the compressed size. Rules and the
// pure decisions live in files.logic.ts (compressionPlan, targetDimensions,
// renameForType, keepCompressed). Work runs in a worker with OffscreenCanvas
// when available, else on a normal canvas; files are compressed one at a time.
// Any failure (e.g. HEIC the browser cannot decode) uploads the original.
// =============================================================================

export interface CompressResult {
  file: File;
  originalSize: number;
  compressed: boolean;
}

let webpSupport: boolean | null = null;
export function canEncodeWebp(): boolean {
  if (webpSupport !== null) return webpSupport;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    webpSupport = c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    webpSupport = false;
  }
  return webpSupport;
}

let worker: Worker | null = null;
let workerBroken = false;
let seq = 0;
const waiting = new Map<number, { resolve: (b: { blob: Blob; type: string }) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./imageCompress.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; blob?: Blob; type?: string; error?: string }>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.ok && e.data.blob) w.resolve({ blob: e.data.blob, type: e.data.type || e.data.blob.type });
      else w.reject(new Error(e.data.error || 'compress failed'));
    };
    worker.onerror = () => {
      workerBroken = true;
      for (const w of waiting.values()) w.reject(new Error('worker failed'));
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
    return worker;
  } catch {
    workerBroken = true;
    return null;
  }
}

async function runOnce(file: File, plan: CompressionPlan): Promise<{ blob: Blob; type: string }> {
  const w = getWorker();
  if (w) {
    try {
      return await new Promise((resolve, reject) => {
        const id = ++seq;
        waiting.set(id, { resolve, reject });
        w.postMessage({ id, file, plan });
      });
    } catch {
      // fall through to the main thread (e.g. the worker cannot decode this image)
    }
  }
  const out = await compressCore(file, plan, (wd, ht) => {
    const c = document.createElement('canvas');
    c.width = wd;
    c.height = ht;
    return c;
  });
  return { blob: out.blob, type: out.type };
}

let queue: Promise<unknown> = Promise.resolve();

/** Compresses one image (queued: one at a time). Returns the original when compression doesn't help. */
export function compressImageForUpload(file: File, purpose: string): Promise<CompressResult> {
  const unchanged: CompressResult = { file, originalSize: file.size, compressed: false };
  if (typeof window === 'undefined' || typeof createImageBitmap === 'undefined') return Promise.resolve(unchanged);
  const plan = compressionPlan(file, purpose, canEncodeWebp());
  if (!plan) return Promise.resolve(unchanged);
  const job = queue.then(async (): Promise<CompressResult> => {
    try {
      const { blob, type } = await runOnce(file, plan);
      if (!keepCompressed(file.size, blob.size)) return unchanged;
      const out = new File([blob], renameForType(file.name, type), { type, lastModified: file.lastModified });
      return { file: out, originalSize: file.size, compressed: true };
    } catch {
      return unchanged;
    }
  });
  queue = job.catch(() => undefined);
  return job;
}
