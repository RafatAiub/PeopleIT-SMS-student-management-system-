import { targetDimensions, type CompressionPlan } from './files.logic';

// T16 image compression — the decode/resize/encode step, shared by the worker
// (OffscreenCanvas) and the main-thread fallback (HTMLCanvasElement).

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export interface CoreResult {
  blob: Blob;
  type: string;
  width: number;
  height: number;
}

function hasTransparency(ctx: Ctx2D, w: number, h: number): boolean {
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

async function encode(canvas: AnyCanvas, type: string, quality: number): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve) => (canvas as HTMLCanvasElement).toBlob(resolve, type, quality));
}

/** Throws when the browser cannot decode the image (e.g. HEIC) — the caller then uploads the original. */
export async function compressCore(file: Blob, plan: CompressionPlan, makeCanvas: (w: number, h: number) => AnyCanvas): Promise<CoreResult> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = targetDimensions(bmp.width, bmp.height, plan.maxSide);
    const canvas = makeCanvas(width, height);
    const ctx = canvas.getContext('2d') as Ctx2D | null;
    if (!ctx) throw new Error('No 2D canvas');
    ctx.drawImage(bmp, 0, 0, width, height);

    let type: string = plan.outType;
    if (plan.keepPngIfTransparent && hasTransparency(ctx, width, height)) type = 'image/png';
    if (type === 'image/jpeg') {
      // JPEG has no alpha: paint transparent areas white instead of black.
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    let blob = await encode(canvas, type, plan.quality);
    // Some browsers silently fall back to PNG for an unsupported type.
    if (blob && blob.type !== type && type === 'image/webp') {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      type = 'image/jpeg';
      blob = await encode(canvas, type, plan.quality);
    }
    if (!blob) throw new Error('Encoding failed');
    return { blob, type: blob.type || type, width, height };
  } finally {
    bmp.close();
  }
}
