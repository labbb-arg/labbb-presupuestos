import { createPrivateKey, sign } from 'node:crypto';
const MAX_GRACE = 7 * 86400000;
export function createOfflineGrantSigner(privatePem, origin, {now=Date.now, graceMs=MAX_GRACE}={}) {
  const key=createPrivateKey(privatePem);
  if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1') throw new Error('Offline grants require a P-256 private key');
  if(new URL(origin).origin!==origin) throw new Error('Invalid grant origin');
  if(!Number.isSafeInteger(graceMs)||graceMs<1||graceMs>MAX_GRACE) throw new Error('Invalid offline grace');
  return function issueGrant(sessionExpires){
    const issuedAt=now();
    const expires=Math.min(issuedAt+graceMs,sessionExpires);
    if(!Number.isSafeInteger(issuedAt)||!Number.isSafeInteger(expires)||expires<=issuedAt) throw new Error('Invalid grant expiry');
    const payload=Buffer.from(JSON.stringify({version:1,product:'labbb-presupuestos',origin,issuedAt,expires})).toString('base64url');
    const signature=sign('sha256',Buffer.from(payload,'ascii'),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
    return payload+'.'+signature;
  };
}
