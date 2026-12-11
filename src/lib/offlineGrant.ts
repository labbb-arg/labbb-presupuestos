const MAX_GRACE = 7 * 86400000;
function decode(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encoding');
  const bytes = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bytes, c => c.charCodeAt(0));
}
export async function verifyOfflineGrant(grant: string, publicKeySpki: string, origin: string, now = Date.now()): Promise<number | null> {
  try {
    if (typeof grant !== 'string' || grant.length > 2048 || !Number.isSafeInteger(now)) return null;
    const parts = grant.split('.');
    if (parts.length !== 2) return null;
    const [payload, signature] = parts;
    const sig = decode(signature);
    if (sig.length !== 64) return null;
    const key = await crypto.subtle.importKey('spki', decode(publicKeySpki), {name:'ECDSA',namedCurve:'P-256'}, false, ['verify']);
    if (!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'}, key, sig, new TextEncoder().encode(payload))) return null;
    const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(payload)));
    if (data.version !== 1 || data.product !== 'labbb-presupuestos' || data.origin !== origin) return null;
    if (!Number.isSafeInteger(data.issuedAt) || !Number.isSafeInteger(data.expires) || data.issuedAt > now || data.expires <= now || data.expires <= data.issuedAt || data.expires-data.issuedAt > MAX_GRACE) return null;
    return data.expires;
  } catch { return null; }
}
