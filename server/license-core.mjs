import { randomBytes, createHash, randomUUID } from 'node:crypto';

const digest = value => createHash('sha256').update(value, 'utf8').digest('hex');
const token = () => randomBytes(32).toString('base64url');
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const DAY = 86400000;

// Prototype only. Persistence adapter must enforce transactions and unique payment references.
export function createLicenseCore(repository, { now = Date.now, activationMs = 7 * DAY, sessionMs = 30 * DAY } = {}) {
  return {
    issueVerifiedPurchase(paymentReference) {
      // Caller must already be an authenticated administrator who verified payment.
      if (typeof paymentReference !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(paymentReference))
        throw new Error('Referencia de compra inválida.');
      const secret = token();
      const id = randomUUID();
      repository.issue({ id, paymentReference, activationHash: digest(secret), activationExpires: now() + activationMs });
      return { id, activationCode: secret };
    },
    redeem(code) {
      if (!validToken(code)) return null;
      const secret = token();
      const at = now();
      const licenseId = repository.redeemAtomically(digest(code), { sessionHash: digest(secret), expires: at + sessionMs }, at);
      return licenseId ? { session: secret, expires: at + sessionMs } : null;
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
