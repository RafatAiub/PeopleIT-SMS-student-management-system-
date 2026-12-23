/**
 * T16 file uploads - pure logic (no React). Mirrors the backend allow/deny
 * lists in docs/features/T16-file-storage.md. The server re-checks everything;
 * this only stops an obviously wrong file before any bytes are sent.
 */
export const MAX_FILE_MB = 25;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

export const FILE_PURPOSES = [
  'general', 'student_document', 'staff_document', 'avatar', 'logo', 'lecture', 'assignment', 'submission', 'notice', 'event',
  'website_media', 'website_download', 'course_lesson', 'ledger_attachment', 'support', 'message', 'hifz', 'import',
  'fee_receipt', 'class_post',
] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

export const ALLOWED_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'heic',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'txt', 'csv', 'rtf', 'zip',
  'mp3', 'm4a', 'wav', 'ogg', 'mp4', 'webm', 'mov',
] as const;

export const BLOCKED_EXTENSIONS = [
  'exe', 'msi', 'bat', 'cmd', 'sh', 'ps1', 'js', 'mjs', 'jar', 'apk', 'dll', 'com', 'scr', 'vbs', 'html', 'htm', 'svg', 'xml',
] as const;

export type FileKind = 'image' | 'pdf' | 'document' | 'spreadsheet' | 'presentation' | 'audio' | 'video' | 'archive' | 'text' | 'other';

const KIND_BY_EXT: Record<string, FileKind> = {
  jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', heic: 'image',
  pdf: 'pdf',
  doc: 'document', docx: 'document', odt: 'document', rtf: 'document',
  xls: 'spreadsheet', xlsx: 'spreadsheet', ods: 'spreadsheet', csv: 'spreadsheet',
  ppt: 'presentation', pptx: 'presentation',
  txt: 'text',
  zip: 'archive',
  mp3: 'audio', m4a: 'audio', wav: 'audio', ogg: 'audio',
  mp4: 'video', webm: 'video', mov: 'video',
};

export type FileErrorCode = 'too_large' | 'empty' | 'type_not_allowed';

export const FILE_ERROR_TEXT: Record<FileErrorCode, string> = {
  too_large: 'File is larger than 25 MB',
  empty: 'This file is empty',
  type_not_allowed: "This file type isn't allowed",
};

export const ACCEPT_ALL = ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',');
export const ACCEPT_IMAGES = 'image/jpeg,image/png,image/webp,image/gif,image/heic,.jpg,.jpeg,.png,.webp,.gif,.heic';

export function fileExtension(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 || i === name.length - 1 ? '' : name.slice(i + 1).toLowerCase();
}

export function fileKind(name: string, contentType?: string | null): FileKind {
  const byExt = KIND_BY_EXT[fileExtension(name)];
  if (byExt) return byExt;
  const t = (contentType || '').toLowerCase();
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('audio/')) return 'audio';
  if (t === 'application/pdf') return 'pdf';
  return 'other';
}

export function isImageFile(name: string, contentType?: string | null): boolean {
  return fileKind(name, contentType) === 'image';
}

/** lucide icon name per kind (the component maps it to the real icon). */
export const ICON_BY_KIND: Record<FileKind, 'Image' | 'FileText' | 'FileSpreadsheet' | 'Presentation' | 'Music' | 'Film' | 'FileArchive' | 'File'> = {
  image: 'Image', pdf: 'FileText', document: 'FileText', spreadsheet: 'FileSpreadsheet', presentation: 'Presentation',
  audio: 'Music', video: 'Film', archive: 'FileArchive', text: 'FileText', other: 'File',
};

/** Returns an error code, or null when the file may be uploaded. */
export function validateFile(file: { name: string; size: number; type?: string }, maxBytes: number = MAX_FILE_BYTES): FileErrorCode | null {
  const ext = fileExtension(file.name);
  if (!ext || (BLOCKED_EXTENSIONS as readonly string[]).includes(ext) || !(ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
    return 'type_not_allowed';
  }
  // Browsers often send '' or a generic type, so only reject a type that is clearly dangerous.
  const t = (file.type || '').toLowerCase();
  if (t && (t === 'text/html' || t === 'image/svg+xml' || t.includes('xml') || t.includes('javascript') || t.includes('x-msdownload'))) {
    return 'type_not_allowed';
  }
  if (file.size <= 0) return 'empty';
  if (file.size > maxBytes) return 'too_large';
  return null;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
export function toBanglaDigits(s: string): string {
  return s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

/** "1.2 MB" / Bangla digits and units in Bangla. Binary units (1 MB = 1024 KB). */
export function formatFileSize(bytes: number | null | undefined, lang: 'en' | 'bn' = 'en'): string {
  const b = typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const units = lang === 'bn' ? ['বাইট', 'কেবি', 'এমবি', 'জিবি', 'টিবি'] : ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = b;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  const num = i === 0 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
  return `${lang === 'bn' ? toBanglaDigits(num) : num} ${units[i]}`;
}

/** Usage ratio 0..1 (null when there is no limit). */
export function usageRatio(usedBytes: number, limitBytes: number | null | undefined): number | null {
  if (!limitBytes || limitBytes <= 0) return null;
  return Math.min(1, Math.max(0, usedBytes / limitBytes));
}

/** Is this stored URL one of our file endpoints (needs the API base / auth)? */
export function isOwnFileUrl(url: string | null | undefined): boolean {
  return !!url && /(^|\/)api\/v1\/files\/[^/?#]+\/open/.test(url);
}

/** Extract the file id from `/api/v1/files/:id/open`. */
export function fileIdFromUrl(url: string | null | undefined): string | null {
  const m = url ? /\/files\/([^/?#]+)\/open/.exec(url) : null;
  return m ? m[1] : null;
}

/** True for links worth accepting in the "paste a link" box. */
export function isHttpUrl(v: string): boolean {
  return /^https?:\/\/\S+$/i.test(v.trim());
}

// ── Image compression (client-side, before upload-url) ───────────────────────
// Uploads go browser → R2 by presigned PUT, so images are shrunk here. The
// runtime part (canvas / worker) lives in lib/imageCompress.ts.

export const IMAGE_MAX_SIDE_DOC = 2000;
export const IMAGE_MAX_SIDE_SMALL = 600;
export const IMAGE_QUALITY = 0.85;

/** Purposes whose images become avatars / logos (small). Everything else: documents/photos. */
const SMALL_IMAGE_PURPOSES = new Set<string>(['avatar', 'logo']);
/** Never re-encoded: data files where the original bytes matter. */
const NO_COMPRESS_PURPOSES = new Set<string>(['import', 'website_download']);

const COMPRESSIBLE_EXT: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
};

export interface CompressionPlan {
  maxSide: number;
  /** Output type; 'image/png' only for a logo PNG that turns out to be transparent (decided after decoding). */
  outType: 'image/webp' | 'image/jpeg';
  quality: number;
  /** Logo PNG: keep PNG if the decoded image has transparency. */
  keepPngIfTransparent: boolean;
  /** HEIC only when the browser can decode it (createImageBitmap); otherwise upload unchanged. */
  needsDecoderCheck: boolean;
}

/** Which images get compressed, and how. null = upload the file unchanged. */
export function compressionPlan(
  file: { name: string; type?: string },
  purpose: string,
  canEncodeWebp: boolean,
): CompressionPlan | null {
  if (NO_COMPRESS_PURPOSES.has(purpose)) return null;
  const ext = fileExtension(file.name);
  const type = (file.type || '').toLowerCase();
  const inType = COMPRESSIBLE_EXT[ext];
  if (!inType) return null; // gif, svg, pdf, office, audio, video, zip, ...
  if (type && type !== 'application/octet-stream' && !type.startsWith('image/')) return null;
  if (type === 'image/gif' || type === 'image/svg+xml') return null;
  return {
    maxSide: SMALL_IMAGE_PURPOSES.has(purpose) ? IMAGE_MAX_SIDE_SMALL : IMAGE_MAX_SIDE_DOC,
    outType: canEncodeWebp ? 'image/webp' : 'image/jpeg',
    quality: IMAGE_QUALITY,
    keepPngIfTransparent: purpose === 'logo' && inType === 'image/png',
    needsDecoderCheck: inType === 'image/heic',
  };
}

/** Fit inside maxSide x maxSide, keeping the aspect ratio. Never upscales. */
export function targetDimensions(width: number, height: number, maxSide: number): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const long = Math.max(w, h);
  if (long <= maxSide) return { width: w, height: h };
  const scale = maxSide / long;
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

const EXT_FOR_TYPE: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

/** Keeps the name, fixes the extension when the type changed (photo.jpg → photo.webp). */
export function renameForType(name: string, type: string): string {
  const want = EXT_FOR_TYPE[type];
  if (!want) return name;
  const ext = fileExtension(name);
  if (ext === want || (want === 'jpg' && ext === 'jpeg')) return name;
  const base = ext ? name.slice(0, name.length - ext.length - 1) : name;
  return `${base || 'image'}.${want}`;
}

/** Upload the compressed version only when it is actually smaller. */
export function keepCompressed(originalBytes: number, compressedBytes: number | null | undefined): boolean {
  return typeof compressedBytes === 'number' && compressedBytes > 0 && compressedBytes < originalBytes;
}

/** "4.8 MB → 420 KB" (Bangla digits/units in Bangla). */
export function formatSaving(fromBytes: number, toBytes: number, lang: 'en' | 'bn' = 'en'): string {
  return `${formatFileSize(fromBytes, lang)} → ${formatFileSize(toBytes, lang)}`;
}
