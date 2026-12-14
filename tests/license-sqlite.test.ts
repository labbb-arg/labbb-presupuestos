import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, statSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createLicenseCore } from '../server/license-core.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { openLicenseRepository } from '../server/license-sqlite.mjs';

// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createLicenseSnapshot, verifyLicenseSnapshot, readSnapshotSequence } from '../server/license-backup.mjs';

// @ts-expect-error Prototype JavaScript module lacks declarations.
import { encryptLicenseSnapshot, decryptLicenseSnapshot } from '../server/backup-encryption.mjs';

// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createBackupWorker } from '../server/backup-worker.mjs';

// @ts-expect-error Prototype JavaScript module lacks declarations.
import { startBackupScheduler } from '../server/backup-scheduler.mjs';

const directories: string[] = [];
const connections: {close():void}[] = [];
function fixture() {
  const dir=mkdtempSync(join(tmpdir(),'labbb-license-'));
  directories.push(dir);
  const filename=join(dir,'licenses.sqlite');
  const open=()=>{const repo=openLicenseRepository(filename);connections.push(repo);return repo;};
  const repo=open();
  return {filename,repo,open,core:createLicenseCore(repo)};
}
afterEach(()=>{
  for(const c of connections.splice(0)) {try {c.close();} catch {}}
  for(const dir of directories.splice(0)) rmSync(dir,{recursive:true,force:true});
});
describe('real SQLite license persistence',()=>{
  it('preserves licenses and sessions across database close and reopen',()=>{
    const {repo,core,open}=fixture();
    const purchase=core.issueVerifiedPurchase('test-purchase');
    const session=core.redeem(purchase.activationCode);
    repo.close();
    const restored=createLicenseCore(open());
    expect(restored.verify(session.session)).toBe(true);
    expect(restored.redeem(purchase.activationCode)).toBeNull();
  });
  it('enforces purchase uniqueness across connections',()=>{
    const {core,open}=fixture();
    core.issueVerifiedPurchase('same-purchase');
    expect(()=>createLicenseCore(open()).issueVerifiedPurchase('same-purchase')).toThrow();
  });
  it('permits only one redemption across independent database connections',()=>{
    const {core,open}=fixture();
    const second=createLicenseCore(open());
    const purchase=core.issueVerifiedPurchase('test-purchase');
    expect(core.redeem(purchase.activationCode)).not.toBeNull();
    expect(second.redeem(purchase.activationCode)).toBeNull();
  });
  it('rolls back consumption if session insertion fails',()=>{
    const {filename,repo,core}=fixture();
    const purchase=core.issueVerifiedPurchase('test-purchase');
    const hash=createHash('sha256').update(purchase.activationCode).digest('hex');
    const raw=new DatabaseSync(filename);
    try {
      raw.exec("CREATE TRIGGER fail_session BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT,'simulated failure'); END;");
      expect(()=>repo.redeemAtomically(hash,{sessionHash:'test-hash',expires:Date.now()+1000},Date.now())).toThrow('simulated failure');
      expect(raw.prepare('SELECT redeemed_at FROM licenses WHERE id=?').get(purchase.id)?.redeemed_at).toBeNull();
      raw.exec('DROP TRIGGER fail_session');
      expect(core.redeem(purchase.activationCode)).not.toBeNull();
    } finally {raw.close();}
  });
  it('persists revocation and stores only credential hashes',()=>{
    const {filename,core,open}=fixture();
    const p=core.issueVerifiedPurchase('test-purchase');
    const s=core.redeem(p.activationCode);
    core.revoke(p.id);
    expect(createLicenseCore(open()).verify(s.session)).toBe(false);
    const raw=new DatabaseSync(filename);
    try {
      const records=JSON.stringify([raw.prepare('SELECT * FROM licenses').all(),raw.prepare('SELECT * FROM sessions').all()]);
      expect(records).not.toContain(p.activationCode);
      expect(records).not.toContain(s.session);
    } finally {raw.close();}
  });
});

describe('sliding session renewal against real SQLite',()=>{
  const DAY=86400000;
  it('extends a valid session beyond its original expiry and persists the extension',()=>{
    const {repo,open}=fixture();
    let now=Date.UTC(2026,11,11);
    const core=createLicenseCore(repo,{now:()=>now});
    const purchase=core.issueVerifiedPurchase('renewal-test');
    const session=core.redeem(purchase.activationCode);
    const initial=session.expires;
    now+=20*DAY;
    expect(core.renew(session.session)).toEqual({expires:now+30*DAY});
    repo.close();
    now=initial+DAY;
    const restored=createLicenseCore(open(),{now:()=>now});
    expect(restored.verify(session.session)).toBe(true);
    expect(restored.renew(session.session)).toEqual({expires:now+30*DAY});
  });
  it('rejects renewal at and beyond the exact expiry boundary',()=>{
    const {repo}=fixture();
    let now=Date.UTC(2026,11,11);
    const core=createLicenseCore(repo,{now:()=>now});
    const purchase=core.issueVerifiedPurchase('expiry-test');
    const session=core.redeem(purchase.activationCode);
    now=session.expires;
    expect(core.renew(session.session)).toBeNull();
    now+=DAY;
    expect(core.renew(session.session)).toBeNull();
    expect(core.verify(session.session)).toBe(false);
  });
  it('cannot renew revoked or recovered sessions',()=>{
    const {repo}=fixture();
    let now=Date.UTC(2026,11,11);
    const core=createLicenseCore(repo,{now:()=>now});
    const a=core.issueVerifiedPurchase('revoked-renewal');
    const b=core.issueVerifiedPurchase('recovered-renewal');
    const sa=core.redeem(a.activationCode);
    const sb=core.redeem(b.activationCode);
    now+=DAY;
    core.revoke(a.id);
    core.recoverVerifiedPurchase(b.id);
    expect(core.renew(sa.session)).toBeNull();
    expect(core.renew(sb.session)).toBeNull();
    expect(core.renew('invalid')).toBeNull();
  });
  it('does not shorten an existing session when a server clock moves backward',()=>{
    const {repo}=fixture();
    let now=Date.UTC(2026,11,11);
    const core=createLicenseCore(repo,{now:()=>now});
    const p=core.issueVerifiedPurchase('clock-test');
    const session=core.redeem(p.activationCode);
    now+=5*DAY;
    const renewed=core.renew(session.session);
    now-=2*DAY;
    expect(core.renew(session.session)).toEqual(renewed);
  });
});

describe('low-write session heartbeat',()=>{
  it('checks active licenses every five minutes without writing until an hour of extension is due',()=>{
    const {repo,filename}=fixture();
    let now=Date.UTC(2026,11,11);
    const core=createLicenseCore(repo,{now:()=>now});
    const p=core.issueVerifiedPurchase('heartbeat-test');
    const session=core.redeem(p.activationCode);
    const raw=new DatabaseSync(filename);
    try {
      raw.exec("CREATE TABLE heartbeat_writes (n INTEGER); CREATE TRIGGER count_renewals AFTER UPDATE ON sessions BEGIN INSERT INTO heartbeat_writes VALUES (1); END;");
      for(let i=0;i<11;i++){
        now+=300000;
        expect(core.renew(session.session)).toEqual({expires:session.expires});
      }
      expect(raw.prepare('SELECT COUNT(*) AS n FROM heartbeat_writes').get()?.n).toBe(0);
      now+=300000;
      expect(core.renew(session.session)).toEqual({expires:now+30*86400000});
      expect(raw.prepare('SELECT COUNT(*) AS n FROM heartbeat_writes').get()?.n).toBe(1);
      core.revoke(p.id);
      expect(core.renew(session.session)).toBeNull();
    } finally {raw.close();}
  });
});

describe('license database snapshots',()=>{
  it('restores a consistent snapshot with active and revoked licenses while source remains open',async()=>{
    const {filename,core}=fixture();
    const a=core.issueVerifiedPurchase('backup-active');
    const b=core.issueVerifiedPurchase('backup-revoked');
    const sa=core.redeem(a.activationCode);
    const sb=core.redeem(b.activationCode);
    core.revoke(b.id);
    const dest=filename+'.snapshot';
    expect(await createLicenseSnapshot(filename,dest)).toEqual({licenses:2,sessions:2});
    expect(statSync(dest).mode&0o777).toBe(0o600);
    const restored=openLicenseRepository(dest);connections.push(restored);
    const restoredCore=createLicenseCore(restored);
    expect(restoredCore.verify(sa.session)).toBe(true);
    expect(restoredCore.verify(sb.session)).toBe(false);
    expect(restoredCore.redeem(a.activationCode)).toBeNull();
    expect(()=>restoredCore.issueVerifiedPurchase('backup-active')).toThrow();
    await expect(createLicenseSnapshot(filename,dest)).rejects.toThrow();
    expect(verifyLicenseSnapshot(dest)).toEqual({licenses:2,sessions:2});
  });
  it('rejects corrupt snapshots and refuses to overwrite the source',async()=>{
    const {filename}=fixture();
    const dest=filename+'.corrupt';
    writeFileSync(dest,'not a database');
    expect(()=>verifyLicenseSnapshot(dest)).toThrow();
    await expect(createLicenseSnapshot(filename,filename)).rejects.toThrow();
  });
});

describe('authenticated encrypted license snapshots',()=>{
  it('round trips an encrypted snapshot without exposing payment references and refuses overwrite',async()=>{
    const {filename,core}=fixture();
    const p=core.issueVerifiedPurchase('private-payment-reference');
    const session=core.redeem(p.activationCode);
    const snapshot=filename+'.snapshot', encrypted=filename+'.enc', restored=filename+'.restored';
    await createLicenseSnapshot(filename,snapshot);
    const key=randomBytes(32);
    encryptLicenseSnapshot(snapshot,encrypted,key);
    expect(readFileSync(encrypted).includes(Buffer.from('private-payment-reference'))).toBe(false);
    expect(statSync(encrypted).mode&0o777).toBe(0o600);
    expect(decryptLicenseSnapshot(encrypted,restored,key)).toEqual({licenses:1,sessions:1});
    expect(readFileSync(restored)).toEqual(readFileSync(snapshot));
    const restoredRepo=openLicenseRepository(restored);connections.push(restoredRepo);
    expect(createLicenseCore(restoredRepo).verify(session.session)).toBe(true);
    expect(()=>encryptLicenseSnapshot(snapshot,encrypted,key)).toThrow();
    expect(()=>decryptLicenseSnapshot(encrypted,restored,key)).toThrow();
  });
  it('rejects incorrect keys and modified encrypted contents before writing a restored database',async()=>{
    const {filename}=fixture();
    const snapshot=filename+'.snapshot', encrypted=filename+'.enc', restored=filename+'.restored';
    await createLicenseSnapshot(filename,snapshot);
    const key=randomBytes(32);
    encryptLicenseSnapshot(snapshot,encrypted,key);
    expect(()=>decryptLicenseSnapshot(encrypted,restored,randomBytes(32))).toThrow();
    expect(existsSync(restored)).toBe(false);
    const bytes=readFileSync(encrypted);bytes[bytes.length-1]^=1;
    writeFileSync(encrypted,bytes);
    expect(()=>decryptLicenseSnapshot(encrypted,restored,key)).toThrow();
    expect(existsSync(restored)).toBe(false);
  });
});

describe('durable commercial backup obligations',()=>{
  it('records critical changes and renewal separately and survives database reopen',()=>{
    const {repo,open}=fixture();
    let now=Date.UTC(2026,11,14);
    const core=createLicenseCore(repo,{now:()=>now});
    expect(repo.backupStatus()).toMatchObject({confirmedSeq:0,latestSeq:0,pending:0,criticalPending:0});
    const p=core.issueVerifiedPurchase('backup-outbox');
    const session=core.redeem(p.activationCode);
    expect(repo.backupStatus()).toMatchObject({pending:2,criticalPending:2});
    now+=3600000;
    core.renew(session.session);
    expect(repo.backupStatus()).toMatchObject({pending:3,criticalPending:2});
    core.recoverVerifiedPurchase(p.id);
    core.revoke(p.id);
    core.revoke(p.id);
    const reopened=open();
    expect(reopened.backupStatus()).toMatchObject({confirmedSeq:0,latestSeq:5,pending:5,criticalPending:4});
  });
  it('does not record failed or rolled back commercial operations',()=>{
    const {repo,core,filename}=fixture();
    const p=core.issueVerifiedPurchase('outbox-rollback');
    expect(()=>core.issueVerifiedPurchase('outbox-rollback')).toThrow();
    const raw=new DatabaseSync(filename);
    try {
      raw.exec("CREATE TRIGGER fail_outbox_test BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT,'test rollback'); END;");
      expect(()=>core.redeem(p.activationCode)).toThrow();
      expect(repo.backupStatus()).toMatchObject({pending:1,criticalPending:1});
      raw.exec('DROP TRIGGER fail_outbox_test');
      expect(core.redeem(p.activationCode)).not.toBeNull();
      expect(repo.backupStatus()).toMatchObject({pending:2,criticalPending:2});
    } finally {raw.close();}
  });
});

describe('external backup checkpoint',()=>{
  it('acknowledges only the events in a verified snapshot, not newer commercial changes',async()=>{
    const {repo,core,filename,open}=fixture();
    const purchase=core.issueVerifiedPurchase('checkpoint-test');
    const snapshot=filename+'.checkpoint';
    await createLicenseSnapshot(filename,snapshot);
    expect(readSnapshotSequence(snapshot)).toBe(1);
    core.redeem(purchase.activationCode);
    expect(repo.backupStatus()).toMatchObject({pending:2,criticalPending:2});
    const at=Date.now();
    expect(repo.confirmExternalBackup(readSnapshotSequence(snapshot),at)).toEqual({confirmedSeq:1,confirmedAt:at});
    expect(open().backupStatus()).toMatchObject({confirmedSeq:1,latestSeq:2,pending:1,criticalPending:1});
    expect(repo.confirmExternalBackup(3,at)).toBeNull();
    expect(repo.confirmExternalBackup(0,at)).toBeNull();
    expect(repo.backupStatus()).toMatchObject({confirmedSeq:1,pending:1});
  });
});

describe('hybrid backup worker',()=>{
  it('confirms critical operations only after exact external readback, retries failures and preserves later changes',async()=>{
    const {repo,core,filename}=fixture();
    let now=Date.UTC(2026,11,14);
    const objects=new Map<string,Buffer>();
    let bad=true;
    let changed=false;
    const p=core.issueVerifiedPurchase('worker-critical');
    const worker=createBackupWorker({repository:repo,source:filename,key:randomBytes(32),now:()=>now,storage:{
      async put(name:string,bytes:Buffer){objects.set(name,Buffer.from(bytes));if(!changed){changed=true;core.redeem(p.activationCode);}},
      async get(name:string){return bad?Buffer.from('invalid'):objects.get(name);}
    }});
    expect((await worker.tick()).status).toBe('failed');
    expect(repo.backupStatus()).toMatchObject({confirmedSeq:0,pending:2});
    expect((await worker.tick()).status).toBe('retry');
    now+=5000;bad=false;
    expect((await worker.tick()).status).toBe('confirmed');
    expect(repo.backupStatus()).toMatchObject({confirmedSeq:2,pending:0});
    expect((await worker.tick()).status).toBe('idle');
    now+=86400000;
    expect((await worker.tick()).status).toBe('confirmed');
  });
});

describe('automatic backup scheduler',()=>{
  it('starts immediately, never overlaps work and waits for active backup on shutdown',async()=>{
    vi.useFakeTimers();
    let release!:()=>void;
    const tick=vi.fn(()=>new Promise<void>(resolve=>{release=resolve;}));
    const scheduler=startBackupScheduler({tick});
    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(tick).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(20000);
      expect(tick).toHaveBeenCalledTimes(1);
      release();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(5000);
      expect(tick).toHaveBeenCalledTimes(2);
      let stopped=false;
      const stopping=scheduler.stop().then(()=>{stopped=true;});
      await Promise.resolve();
      expect(stopped).toBe(false);
      release();
      await stopping;
      await vi.advanceTimersByTimeAsync(20000);
      expect(tick).toHaveBeenCalledTimes(2);
    } finally {release?.();await scheduler.stop();vi.useRealTimers();}
  });
});
