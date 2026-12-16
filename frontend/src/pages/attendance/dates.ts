// B130: attendance dates are calendar days in the school's local time.
// `toISOString()` converts to UTC, so between midnight and 06:00 in
// Bangladesh it returned yesterday and today counted as "a future date".

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD. */
export const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local calendar month as YYYY-MM. */
export const ym = (d: Date): string => ymd(d).slice(0, 7);

/** Today in local time, YYYY-MM-DD. */
export const todayStr = (): string => ymd(new Date());

/** Parse YYYY-MM-DD as local midnight (new Date('YYYY-MM-DD') is UTC midnight). */
export const parseYmd = (s: string): Date => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(NaN);
};
