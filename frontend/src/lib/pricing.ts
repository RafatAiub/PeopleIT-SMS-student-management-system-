// PeopleNIT price list maths. Mirror of backend priceList.logic.ts
// (priceForStudents); the backend tests pin the numbers. The table itself
// always comes from GET /public/pricing, never from this file.

export interface PriceSlab {
  minStudents: number;
  rate: number;
  minimum: number;
}

export function slabFor(slabs: PriceSlab[], students: number): PriceSlab | null {
  if (!slabs.length) return null;
  const n = Math.max(0, Math.trunc(students));
  let pick = slabs[0];
  for (const s of slabs) if (s.minStudents <= n) pick = s;
  return pick;
}

/** Monthly price in taka: students × rate, never below the slab minimum. */
export function priceForStudents(slabs: PriceSlab[], students: number): { slab: PriceSlab | null; total: number } {
  const n = Math.max(0, Math.trunc(students || 0));
  const slab = slabFor(slabs, n);
  if (!slab || n === 0) return { slab, total: 0 };
  return { slab, total: Math.max(Math.round(n * slab.rate * 100) / 100, slab.minimum) };
}

/** "Under 100", "100–299", "500+" for slab i. */
export function slabRange(slabs: PriceSlab[], i: number): { from: number; to: number | null } {
  const next = slabs[i + 1];
  return { from: slabs[i].minStudents, to: next ? next.minStudents - 1 : null };
}

/** "8801711000000" style digits for https://wa.me links. */
export function whatsappDigits(v: string | null | undefined): string | null {
  const d = (v ?? '').replace(/\D/g, '');
  if (!d) return null;
  return d.startsWith('0') ? `88${d}` : d;
}

/** "৳3,000" with Latin digits (prices are quoted, not localised numbers). */
export function taka(n: number): string {
  return `৳${Math.round(n).toLocaleString('en-IN')}`;
}
