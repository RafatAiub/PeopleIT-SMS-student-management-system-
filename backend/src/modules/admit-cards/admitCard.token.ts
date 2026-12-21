import crypto from 'crypto';
import { env } from '../../config/env';

// =============================================================================
// Admit card verify tokens — pure, DB-free (2026-12-21).
//
// Format:  <studentId>.<examId>.<sig>
//   sig = base64url(HMAC-SHA256(QR_SECRET, "PA1|institutionId|studentId|examId"))
//         cut to 16 chars (96 bits).
//
// Same approach as the QR check-in tokens (qr.token.ts): the institutionId is
// signed but not printed, so the public verify endpoint looks the student up,
// then checks the signature with THAT student's institutionId. A token made
// for school A never validates for school B, and any edit breaks the
// signature. No database row is needed. Tokens don't expire (the card is
// printed); rotating QR_SECRET revokes every token at once.
// Kept short so the URL fits a ~9 mm QR on the 4-per-page card.
// =============================================================================

export const ADMIT_TOKEN_TAG = 'PA1';
const SIG_LEN = 16;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SIG_RE = new RegExp(`^[A-Za-z0-9_-]{${SIG_LEN}}$`);
/** Shape check for the route param (no DB, no secret). */
export const ADMIT_TOKEN_RE = new RegExp(`^[A-Za-z0-9_-]{1,64}\\.[A-Za-z0-9_-]{1,64}\\.[A-Za-z0-9_-]{${SIG_LEN}}$`);

function signature(institutionId: string, studentId: string, examId: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${ADMIT_TOKEN_TAG}|${institutionId}|${studentId}|${examId}`)
    .digest('base64url')
    .slice(0, SIG_LEN);
}

export function signAdmitToken(institutionId: string, studentId: string, examId: string, secret: string): string {
  if (!institutionId || !ID_RE.test(studentId) || !ID_RE.test(examId)) throw new Error('Invalid admit card token subject');
  return `${studentId}.${examId}.${signature(institutionId, studentId, examId, secret)}`;
}

/** Splits a well-formed token (signature NOT checked). */
export function parseAdmitToken(token: string): { studentId: string; examId: string } | null {
  const parts = (token ?? '').trim().split('.');
  if (parts.length !== 3) return null;
  const [studentId, examId, sig] = parts;
  if (!ID_RE.test(studentId) || !ID_RE.test(examId) || !SIG_RE.test(sig)) return null;
  return { studentId, examId };
}

/** The subject when the token is well-formed and signed for this institution, else null. */
export function verifyAdmitToken(token: string, institutionId: string, secret: string): { studentId: string; examId: string } | null {
  const parsed = parseAdmitToken(token);
  if (!parsed || !institutionId) return null;
  const sig = token.trim().split('.')[2];
  const a = Buffer.from(sig);
  const b = Buffer.from(signature(institutionId, parsed.studentId, parsed.examId, secret));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return parsed;
}

/** The link printed in the admit card QR. */
export function admitVerifyUrl(token: string): string {
  return `${env.FRONTEND_URL || 'http://localhost:5173'}/verify/admit/${token}`;
}
