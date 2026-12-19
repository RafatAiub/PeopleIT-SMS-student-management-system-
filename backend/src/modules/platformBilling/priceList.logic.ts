// =============================================================================
// PeopleNIT price list (owner decision 2026-12-19). Pure logic, no database.
//
// A school pays `rate` taka per active student per month. The rate comes from
// the slab its student count falls in, and each slab has a minimum bill so a
// school's bill never drops when it grows past a boundary:
//   under 100 → ৳30 · 100–299 → ৳20 (min ৳3,000) · 300–499 → ৳15 (min ৳6,000)
//   500 and up → ৳10 (min ৳7,500)
// The super-admin edits the table (PlatformPriceList); invoices, the public
// pricing endpoint and the upgrade page all price through priceForStudents.
// =============================================================================

export interface PriceSlab {
  /** First student count this slab applies to (the first slab starts at 0). */
  minStudents: number;
  /** Taka per student per month. */
  rate: number;
  /** Minimum monthly bill in taka for this slab (0 = none). */
  minimum: number;
}

export const DEFAULT_SLABS: PriceSlab[] = [
  { minStudents: 0, rate: 30, minimum: 0 },
  { minStudents: 100, rate: 20, minimum: 3000 },
  { minStudents: 300, rate: 15, minimum: 6000 },
  { minStudents: 500, rate: 10, minimum: 7500 },
];

const MAX_SLABS = 20;

function num(v: unknown, field: string, i: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Row ${i + 1}: ${field} must be a number`);
  if (v < 0) throw new Error(`Row ${i + 1}: ${field} cannot be negative`);
  return v;
}

/** Checks a price table and returns a clean copy. Throws with a readable message. */
export function validateSlabs(input: unknown): PriceSlab[] {
  if (!Array.isArray(input) || input.length === 0) throw new Error('The price list needs at least one row');
  if (input.length > MAX_SLABS) throw new Error(`The price list can have at most ${MAX_SLABS} rows`);
  const out: PriceSlab[] = input.map((row, i) => {
    if (!row || typeof row !== 'object') throw new Error(`Row ${i + 1} is not valid`);
    const r = row as Record<string, unknown>;
    const minStudents = num(r.minStudents, 'Students from', i);
    if (!Number.isInteger(minStudents)) throw new Error(`Row ${i + 1}: Students from must be a whole number`);
    return { minStudents, rate: num(r.rate, 'Rate', i), minimum: num(r.minimum, 'Minimum', i) };
  });
  if (out[0].minStudents !== 0) throw new Error('The first row must start at 0 students');
  for (let i = 1; i < out.length; i++) {
    if (out[i].minStudents <= out[i - 1].minStudents) {
      throw new Error(`Row ${i + 1} must start at more students than row ${i}`);
    }
  }
  for (let i = 0; i < out.length; i++) {
    if (out[i].rate <= 0) throw new Error(`Row ${i + 1}: Rate must be more than 0`);
  }
  // A bigger school never pays less: the first bill of each band must be at
  // least the last bill of the band before it (raise this row's minimum).
  for (let i = 1; i < out.length; i++) {
    const n = out[i].minStudents;
    const lastBefore = Math.max((n - 1) * out[i - 1].rate, out[i - 1].minimum);
    const firstHere = Math.max(n * out[i].rate, out[i].minimum);
    if (firstHere < lastBefore) {
      throw new Error(`Row ${i + 1}: ${n} students would pay less than ${n - 1}. Set this row's minimum to at least ${Math.ceil(lastBefore)}`);
    }
  }
  return out;
}

/** The slab a school with `students` active students falls in. */
export function slabFor(slabs: PriceSlab[], students: number): PriceSlab {
  const n = Math.max(0, Math.trunc(students));
  let pick = slabs[0];
  for (const s of slabs) if (s.minStudents <= n) pick = s;
  return pick;
}

/** Monthly price in taka: count × rate, never below the slab's minimum. */
export function priceForStudents(slabs: PriceSlab[], students: number): { slab: PriceSlab; base: number; total: number } {
  const n = Math.max(0, Math.trunc(students));
  const slab = slabFor(slabs, n);
  const base = Math.round(n * slab.rate * 100) / 100;
  // A school with no students owes nothing, even in a slab with a minimum.
  const total = n === 0 ? 0 : Math.max(base, slab.minimum);
  return { slab, base, total };
}

/** "100–299" / "500+" label of a slab, for invoice lines and screens. */
export function slabRangeLabel(slabs: PriceSlab[], slab: PriceSlab): string {
  const i = slabs.indexOf(slab);
  const next = i >= 0 ? slabs[i + 1] : undefined;
  return next ? `${slab.minStudents}–${next.minStudents - 1}` : `${slab.minStudents}+`;
}
