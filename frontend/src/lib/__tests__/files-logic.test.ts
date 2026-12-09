/**
 * Pure-logic tests for lib/files.logic.ts. Self-running:
 *
 *   npx esbuild src/lib/__tests__/files-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/files-tests.cjs && node <tmp>/files-tests.cjs
 */
import assert from 'node:assert/strict';
import {
  MAX_FILE_BYTES, validateFile, formatFileSize, toBanglaDigits, fileKind, usageRatio, isOwnFileUrl, fileIdFromUrl, isHttpUrl, fileExtension,
} from '../files.logic';

let passed = 0;
function test(name: string, fn: () => void) {
  try { fn(); passed += 1; } catch (e) { console.error(`FAIL: ${name}`); console.error(e); process.exit(1); }
}

test('allows common files', () => {
  assert.equal(validateFile({ name: 'a.pdf', size: 100, type: 'application/pdf' }), null);
  assert.equal(validateFile({ name: 'Photo.JPG', size: 100, type: 'image/jpeg' }), null);
  assert.equal(validateFile({ name: 'x.docx', size: 100, type: '' }), null);
  assert.equal(validateFile({ name: 'x.mp4', size: 100, type: 'application/octet-stream' }), null);
});
test('blocks executables, scripts and xss types', () => {
  for (const n of ['a.exe', 'a.sh', 'a.js', 'a.html', 'a.htm', 'a.svg', 'a.xml', 'a.apk', 'a.PS1']) {
    assert.equal(validateFile({ name: n, size: 10 }), 'type_not_allowed', n);
  }
});
test('blocks double extension tricks and no extension', () => {
  assert.equal(validateFile({ name: 'a.pdf.exe', size: 10 }), 'type_not_allowed');
  assert.equal(validateFile({ name: 'noext', size: 10 }), 'type_not_allowed');
  assert.equal(validateFile({ name: 'a.', size: 10 }), 'type_not_allowed');
});
test('blocks html mime even with a fine extension', () => {
  assert.equal(validateFile({ name: 'a.txt', size: 10, type: 'text/html' }), 'type_not_allowed');
});
test('size limit is 25 MB inclusive', () => {
  assert.equal(validateFile({ name: 'a.pdf', size: MAX_FILE_BYTES }), null);
  assert.equal(validateFile({ name: 'a.pdf', size: MAX_FILE_BYTES + 1 }), 'too_large');
  assert.equal(validateFile({ name: 'a.pdf', size: 0 }), 'empty');
});
test('formatFileSize en/bn', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(25 * 1024 * 1024), '25 MB');
  assert.equal(formatFileSize(1536, 'bn'), '১.৫ কেবি');
  assert.equal(formatFileSize(null), '0 B');
});
test('toBanglaDigits', () => assert.equal(toBanglaDigits('a1.20'), 'a১.২০'));
test('fileKind', () => {
  assert.equal(fileKind('a.png'), 'image');
  assert.equal(fileKind('a.xlsx'), 'spreadsheet');
  assert.equal(fileKind('a.zzz', 'video/x-foo'), 'video');
  assert.equal(fileKind('a.zzz'), 'other');
  assert.equal(fileExtension('a.b.PDF'), 'pdf');
});
test('usageRatio', () => {
  assert.equal(usageRatio(5, null), null);
  assert.equal(usageRatio(5, 0), null);
  assert.equal(usageRatio(5, 10), 0.5);
  assert.equal(usageRatio(50, 10), 1);
});
test('own file url detection', () => {
  assert.equal(isOwnFileUrl('/api/v1/files/abc123/open'), true);
  assert.equal(isOwnFileUrl('https://x.test/api/v1/files/abc/open?download=1'), true);
  assert.equal(isOwnFileUrl('https://drive.google.com/x'), false);
  assert.equal(isOwnFileUrl('data:image/png;base64,AAA'), false);
  assert.equal(fileIdFromUrl('/api/v1/files/abc123/open'), 'abc123');
  assert.equal(fileIdFromUrl('https://y.z'), null);
});
test('isHttpUrl', () => {
  assert.equal(isHttpUrl('https://youtube.com/x'), true);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(isHttpUrl('ftp://a'), false);
});
console.log(`files-logic: ${passed} tests passed`);
