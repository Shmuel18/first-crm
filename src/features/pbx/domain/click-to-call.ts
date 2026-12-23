import { normalizeIsraeliPhone } from '@/lib/validators/il-phone';

const C2C_ORIGIN = 'https://app.telclick.co.il';
const C2C_PATH = '/click2call.php';
// ClickCall's per-extension key: "<hex>-<digits>-<digits>".
const SECRET_SHAPE = /^[0-9a-f]{16,64}-[0-9]{3,15}-[0-9]{3,15}$/i;

/**
 * The extension secret out of a pasted ClickCall click2call link (the owner
 * copies it from the IP-extensions screen). Only that link shape is accepted,
 * so a pasted look-alike can never make the server call another host.
 */
export function parseClickToCallLink(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.origin !== C2C_ORIGIN || url.pathname !== C2C_PATH) return null;
  const secret = url.searchParams.get('exten');
  return secret && SECRET_SHAPE.test(secret) ? secret : null;
}

/** The request that makes the desk phone dial `phone`, answering on speaker. */
export function buildClickToCallUrl(secret: string, phone: string): string | null {
  const number = normalizeIsraeliPhone(phone);
  if (!number || !SECRET_SHAPE.test(secret)) return null;
  const q = new URLSearchParams({ exten: secret, auto_answer: 'yes', phone: number });
  return `${C2C_ORIGIN}${C2C_PATH}?${q.toString()}`;
}
