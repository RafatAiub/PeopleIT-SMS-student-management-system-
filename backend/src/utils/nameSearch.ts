/**
 * B026: "Arian Rahman" must find the student whose first name is Arian and
 * last name Rahman. Splits the search into words; every word must match at
 * least one of the given fields (AND of ORs). One word behaves as before.
 */
export function wordSearch(search: string | undefined | null, fields: string[]) {
  const words = (search ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (words.length === 0) return {};
  const anyField = (w: string) => ({
    OR: fields.map((f) => ({ [f]: { contains: w, mode: 'insensitive' as const } })),
  });
  return words.length === 1 ? anyField(words[0]) : { AND: words.map(anyField) };
}
