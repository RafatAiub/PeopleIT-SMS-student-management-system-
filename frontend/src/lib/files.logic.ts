/**
 * T16 file uploads - pure logic (no React). Mirrors the backend allow/deny
 * lists in docs/features/T16-file-storage.md. The server re-checks everything;
 * this only stops an obviously wrong file before any bytes are sent.
 */
export const MAX_FILE_MB = 25;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

export const FILE_PURPOSES = [
  'general', 'student_document', 'avatar', 'logo', 'lecture', 'assignment', 'submission', 'notice', 'event',
  'website_media', 'website_download', 'course_lesson', 'ledger_attachment', 'support', 'message', 'hifz', 'import',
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
