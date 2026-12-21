/**
 * Legal pages settings. The owner edits only this file (plus the placeholders
 * in legalContent.en.ts / legalContent.bn.ts, marked in [square brackets]).
 */

/** Set to false once the texts have been reviewed by a lawyer: removes the yellow banner on all three pages. */
export const LEGAL_DRAFT = true;

/** ISO date shown as "Last updated" on every legal page. */
export const LEGAL_LAST_UPDATED = '2026-11-30';

export type LegalSection = { h: string; p?: string[]; ul?: string[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };
export type LegalDocs = { terms: LegalDoc; privacy: LegalDoc; refund: LegalDoc; deletion: LegalDoc };
export type LegalKind = keyof LegalDocs;
