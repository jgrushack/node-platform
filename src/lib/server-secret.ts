import { createHmac, timingSafeEqual } from "node:crypto";

// Signs short values with a key only the server has. The service-role key is
// already a required server secret, so no new environment variable is needed;
// each use passes its own purpose so signatures can't be swapped between uses.
function key(): string {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!k) throw new Error("Missing env var: SUPABASE_SERVICE_ROLE_KEY");
  return k;
}

export function sign(purpose: string, value: string): string {
  return createHmac("sha256", key()).update(`${purpose}:${value}`).digest("base64url");
}

export function signatureMatches(purpose: string, value: string, signature: string): boolean {
  const expected = Buffer.from(sign(purpose, value));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
