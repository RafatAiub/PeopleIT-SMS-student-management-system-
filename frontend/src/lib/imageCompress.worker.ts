/// <reference lib="webworker" />
import { compressCore } from './imageCompress.core';
import type { CompressionPlan } from './files.logic';

// T16: image compression off the main thread (OffscreenCanvas).
interface Job { id: number; file: Blob; plan: CompressionPlan }

self.onmessage = async (e: MessageEvent<Job>) => {
  const { id, file, plan } = e.data;
  try {
    const out = await compressCore(file, plan, (w, h) => new OffscreenCanvas(w, h));
    (self as unknown as Worker).postMessage({ id, ok: true, blob: out.blob, type: out.type });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
