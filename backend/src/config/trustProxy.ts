// =============================================================================
// TRUST_PROXY → Express "trust proxy" (sec-fixes S2).
//
// Use a hop count ("1" on Render: one proxy in front of the app). `true`
// trusts EVERY X-Forwarded-For entry, so a client can send its own header and
// pick any IP it likes — that bypasses every per-IP rate limit. Numbers become
// a hop count, "true"/"false" booleans, anything else ("loopback", a CIDR
// list) is passed to Express unchanged. Unset/blank → undefined (leave the
// Express default, which trusts nothing).
// =============================================================================

export type TrustProxySetting = boolean | number | string;

export function parseTrustProxy(raw: string | undefined): TrustProxySetting | undefined {
  const v = (raw ?? '').trim();
  if (!v) return undefined;
  if (/^\d+$/.test(v)) return Number(v);
  if (v.toLowerCase() === 'true') return true;
  if (v.toLowerCase() === 'false') return false;
  return v;
}
