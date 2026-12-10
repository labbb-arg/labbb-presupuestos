import { describe, it, expect } from 'vitest';
// @ts-expect-error Prototype JavaScript module has not yet been given TypeScript declarations.
import { createLicenseCore } from '../server/license-core.mjs';

type License = { id:string; paymentReference:string; activationHash:string; activationExpires:number; redeemed?:boolean; revoked?:boolean };
type Session = { sessionHash:string; expires:number; licenseId?:string };

function setup() {
  let time = 1000;
  const licenses = new Map<string, License>();
  const sessions = new Map<string, Session>();
  const repository = {
    issue(record: License) {
      if ([...licenses.values()].some(x => x.paymentReference === record.paymentReference)) throw Error('duplicate purchase');
      licenses.set(record.id, record);
    },
    redeemAtomically(hash:string, session:Session, at:number) {
      const l = [...licenses.values()].find(x => x.activationHash === hash);
      if (!l || l.revoked || l.redeemed || l.activationExpires <= at) return null;
      l.redeemed = true;
      sessions.set(session.sessionHash, {...session,licenseId:l.id});
      return l.id;
    },
    isSessionActive(hash:string, at:number) {
      const s = sessions.get(hash);
      return Boolean(s && s.expires > at && s.licenseId && !licenses.get(s.licenseId)?.revoked);
    },
    revoke(id:string) { const l=licenses.get(id); if(l) l.revoked=true; }
  };
  return { core:createLicenseCore(repository,{now:()=>time,activationMs:100,sessionMs:200}), licenses,sessions, advance:(ms:number)=>{time+=ms;} };
}
describe('portable license prototype',()=>{
  it('issues distinct random codes and stores no plaintext credentials',()=>{
    const {core,licenses,sessions}=setup();
    const a=core.issueVerifiedPurchase('purchase-a');
    const b=core.issueVerifiedPurchase('purchase-b');
    expect(a.activationCode).not.toBe(b.activationCode);
    expect(a.activationCode).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const s=core.redeem(a.activationCode);
    expect(s).not.toBeNull();
    expect(JSON.stringify([...licenses.values(),...sessions.values()])).not.toContain(a.activationCode);
    expect(JSON.stringify([...sessions.values()])).not.toContain(s.session);
    expect(core.verify(s.session)).toBe(true);
  });
  it('rejects duplicate purchase references and malformed codes',()=>{
    const {core}=setup();
    core.issueVerifiedPurchase('purchase-a');
    expect(()=>core.issueVerifiedPurchase('purchase-a')).toThrow();
    expect(core.redeem('invalid')).toBeNull();
    expect(core.verify('invalid')).toBe(false);
  });
  it('rejects replay of redeemed codes',()=>{
    const {core}=setup();
    const a=core.issueVerifiedPurchase('purchase-a');
    expect(core.redeem(a.activationCode)).not.toBeNull();
    expect(core.redeem(a.activationCode)).toBeNull();
  });
  it('rejects expired activation codes',()=>{
    const {core,advance}=setup();
    const a=core.issueVerifiedPurchase('purchase-a');
    advance(100);
    expect(core.redeem(a.activationCode)).toBeNull();
  });
  it('expires sessions at the configured boundary',()=>{
    const {core,advance}=setup();
    const s=core.redeem(core.issueVerifiedPurchase('purchase-a').activationCode);
    advance(199);
    expect(core.verify(s.session)).toBe(true);
    advance(1);
    expect(core.verify(s.session)).toBe(false);
  });
  it('invalidates sessions and unused codes on revocation',()=>{
    const {core}=setup();
    const a=core.issueVerifiedPurchase('purchase-a');
    const b=core.issueVerifiedPurchase('purchase-b');
    const s=core.redeem(a.activationCode);
    core.revoke(a.id); core.revoke(b.id);
    expect(core.verify(s.session)).toBe(false);
    expect(core.redeem(b.activationCode)).toBeNull();
  });
});
