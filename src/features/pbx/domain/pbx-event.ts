/**
 * Pure helpers for capturing PBX webhooks as-is (migration 262). Nothing here
 * interprets the call — that's a later phase, once real traffic shows what the
 * PBX actually sends.
 */

/** Largest body we store; a call event is a few hundred bytes. */
export const MAX_PBX_BODY_BYTES = 64 * 1024;

/** Query params that carry the shared secret — never stored. */
const SECRET_PARAMS = new Set(['token', 'secret', 'key']);

/** Query string as a flat object, minus the secret (repeated keys → last wins). */
export function queryWithoutSecret(params: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of params) if (!SECRET_PARAMS.has(k.toLowerCase())) out[k] = v;
  return out;
}

/**
 * Best-effort structured copy of the body: JSON when it parses, form fields
 * when form-encoded, otherwise null (the raw text is stored regardless).
 */
export function parsePbxBody(contentType: string | null, text: string): unknown {
  if (!text) return null;
  const type = (contentType ?? '').toLowerCase();
  if (type.includes('json') || /^\s*[[{]/.test(text)) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  }
  if (type.includes('x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  return null;
}
