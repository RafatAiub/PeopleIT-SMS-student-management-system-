import apiClient from '@/api/client';

/** Parent loop (gap review D) — backend: attendance.alerts.ts, exams.service.ts. */
export interface SmsCapacity {
  planIncludesSms: boolean;
  smsLive: boolean;
  enforced: boolean;
  balance: number;
  freeRemaining: number;
  available: number | null;
}

/** Honest counts for one SMS batch (also the dry-run "plan" in previews). */
export interface SmsBatchResult {
  /** Handed to the SMS queue (preview: would be). */
  queued: number;
  /** Texted before for the same day/exam — never sent twice. */
  alreadySent: number;
  noPhone: number;
  optedOut: number;
  blockedNoCredits: number;
}

export interface AbsencePreview {
  absent: number;
  recipients: number;
  withPhone: number;
  plan: SmsBatchResult;
  sms: SmsCapacity;
}

export interface ResultsNoticePreview {
  examName: string;
  isPublished: boolean;
  students: number;
  recipients: number;
  withPhone: number;
  smsPlan: SmsBatchResult;
  sms: SmsCapacity;
}

export interface RegisterRef {
  className: string;
  sectionName: string;
  /** YYYY-MM-DD */
  date: string;
}

export const parentLoopApi = {
  absencePreview: (r: RegisterRef) =>
    apiClient.get('/attendance/absence-alerts', { params: r }).then((res) => res.data.data as AbsencePreview),
  sendAbsenceSms: (r: RegisterRef) =>
    apiClient.post('/attendance/absence-alerts', r).then((res) => res.data.data as SmsBatchResult & { absent: number }),
  resultsPreview: (examId: string) =>
    apiClient.get(`/exams/${examId}/notify-results`).then((res) => res.data.data as ResultsNoticePreview),
  notifyResults: (examId: string, sms: boolean) =>
    apiClient.post(`/exams/${examId}/notify-results`, { sms }).then((res) => res.data.data as { students: number; recipients: number; sms: SmsBatchResult | null }),
};

/** Credits short for an SMS to everyone with a phone? (null available ⇒ not enforced). */
export function creditsShort(sms: SmsCapacity, needed: number): boolean {
  return sms.available !== null && sms.available < needed;
}

/** Toast-friendly summary lines for a batch result: [key, n] pairs, zeros left out. */
export function batchSummary(r: SmsBatchResult): Array<[string, number]> {
  const rows: Array<[string, number]> = [
    ['{n} SMS sent to the queue', r.queued],
    ['{n} already texted earlier', r.alreadySent],
    ['{n} skipped: no phone number', r.noPhone],
    ['{n} skipped: turned off SMS', r.optedOut],
    ['{n} blocked: not enough SMS credits', r.blockedNoCredits],
  ];
  return rows.filter(([, n], i) => i === 0 || n > 0);
}
