import { randomBytes, createHash, randomUUID } from 'node:crypto';

const digest = value => createHash('sha256').update(value, 'utf8').digest('hex');
const token = () => randomBytes(32).toString('base64url');
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const DAY = 86400000;

// Prototype only. Persistence adapter must enforce transactions and unique payment references.
export function createLicenseCore(repository, { now = Date.now, activationMs = 7 * DAY, sessionMs = 30 * DAY } = {}) {
  return {
    listLicenses(limit = 50, offset = 0) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100 || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
        throw new Error('Paginación inválida.');
      const at = now();
      return repository.list(limit, offset).map(row => ({
        id: row.id, paymentReference: row.paymentReference, activationExpires: row.activationExpires,
        redeemedAt: row.redeemedAt, revokedAt: row.revokedAt,
        status: row.revokedAt !== null ? 'revoked' : row.redeemedAt !== null ? 'activated' : row.activationExpires <= at ? 'expired' : 'pending'
      }));
    },
    issueVerifiedPurchase(paymentReference) {
      // Caller must already be an authenticated administrator who verified payment.
      if (typeof paymentReference !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(paymentReference))
        throw new Error('Referencia de compra inválida.');
      const secret = token();
      const id = randomUUID();
      repository.issue({ id, paymentReference, activationHash: digest(secret), activationExpires: now() + activationMs });
      return { id, activationCode: secret };
    },
    recoverVerifiedPurchase(id) {
      // Administrator must verify the original purchaser independently before calling.
      if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
      const secret = token();
      const at = now();
      return repository.recoverAtomically(id, digest(secret), at + activationMs, at)
        ? { id, activationCode: secret } : null;
    },
    redeem(code) {
      if (!validToken(code)) return null;
      const secret = token();
      const at = now();
      const licenseId = repository.redeemAtomically(digest(code), { sessionHash: digest(secret), expires: at + sessionMs }, at);
      return licenseId ? { session: secret, expires: at + sessionMs } : null;
    },
    renew(session) {
      if (!validToken(session)) return null;
      const at = now();
      const expires = repository.renewSession(digest(session), at, at + sessionMs);
      return expires === null ? null : { expires };
    },
    verify(session) {
      if (!validToken(session)) return false;
      return repository.isSessionActive(digest(session), now());
    },
    revoke(id) {
      repository.revoke(id, now());
    },
  };
}
