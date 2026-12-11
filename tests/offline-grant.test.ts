import { describe, it, expect } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createOfflineGrantSigner } from '../server/offline-grant.mjs';
import { verifyOfflineGrant } from '../src/lib/offlineGrant';
const DAY=86400000;
const origin='https://presupuestos.example.test';
const now=Date.UTC(2026,11,11);
function keys(){
  const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  return {pem:pair.privateKey.export({type:'pkcs8',format:'pem'}),spki:pair.publicKey.export({type:'spki',format:'der'}).toString('base64url')};
}
describe('signed offline authorization',()=>{
  it('verifies a real server-issued signature and limits grace to seven days',async()=>{
    const k=keys();
    const issue=createOfflineGrantSigner(k.pem,origin,{now:()=>now});
    const grant=issue(now+30*DAY);
    expect(await verifyOfflineGrant(grant,k.spki,origin,now+DAY)).toBe(now+7*DAY);
  });
  it('does not extend beyond the remaining session lifetime',async()=>{
    const k=keys();
    const grant=createOfflineGrantSigner(k.pem,origin,{now:()=>now})(now+DAY);
    expect(await verifyOfflineGrant(grant,k.spki,origin,now)).toBe(now+DAY);
    expect(await verifyOfflineGrant(grant,k.spki,origin,now+DAY)).toBeNull();
  });
  it('rejects expired, future-dated and wrong-origin grants',async()=>{
    const k=keys();
    const grant=createOfflineGrantSigner(k.pem,origin,{now:()=>now})(now+30*DAY);
    expect(await verifyOfflineGrant(grant,k.spki,origin,now-1)).toBeNull();
    expect(await verifyOfflineGrant(grant,k.spki,origin,now+7*DAY)).toBeNull();
    expect(await verifyOfflineGrant(grant,k.spki,'https://other.example.test',now)).toBeNull();
  });
  it('rejects altered payloads, signatures and unrelated public keys',async()=>{
    const k=keys();
    const grant=createOfflineGrantSigner(k.pem,origin,{now:()=>now})(now+30*DAY);
    const [payload,sig]=grant.split('.');
    const decoded=JSON.parse(Buffer.from(payload,'base64url').toString());
    decoded.expires+=DAY;
    const altered=Buffer.from(JSON.stringify(decoded)).toString('base64url');
    expect(await verifyOfflineGrant(altered+'.'+sig,k.spki,origin,now)).toBeNull();
    expect(await verifyOfflineGrant(payload+'.'+(sig[0]==='A'?'B':'A')+sig.slice(1),k.spki,origin,now)).toBeNull();
    expect(await verifyOfflineGrant(grant,keys().spki,origin,now)).toBeNull();
  });
  it('rejects malformed grants and invalid signing parameters',async()=>{
    const k=keys();
    for(const grant of ['', 'invalid', 'a.b.c', 'x'.repeat(2049)])
      expect(await verifyOfflineGrant(grant,k.spki,origin,now)).toBeNull();
    expect(()=>createOfflineGrantSigner(k.pem,origin,{graceMs:8*DAY})).toThrow();
    expect(()=>createOfflineGrantSigner(k.pem,origin,{now:()=>now})(now)).toThrow();
  });
});
