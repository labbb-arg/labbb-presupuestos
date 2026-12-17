import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createLicenseSnapshot, readSnapshotSequence } from './license-backup.mjs';
import { encryptLicenseSnapshot } from './backup-encryption.mjs';

const MINUTE=60000, DAY=86400000;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
// The storage adapter must durably store immutable objects independently of
// the VPS and retrieve their exact contents. No production adapter is assumed.
export function createBackupWorker({repository,source,key,storage,budget,now=Date.now,onFailure=()=>{}}){
  if(!Buffer.isBuffer(key)||key.length!==32) throw Error('Invalid backup key');
  if(typeof storage?.put!=='function'||typeof storage?.get!=='function') throw Error('External storage adapter required');
  let running=false, failures=0, retryAt=0;
  async function tick(){
    if(running) return {status:'busy'};
    const at=now();
    if(at<retryAt) return {status:'retry',retryAt};
    running=true;
    let directory;
    try {
      const state=repository.backupStatus();
      const age=state.confirmedAt===null?Infinity:Math.max(0,at-state.confirmedAt);
      if(!state.criticalPending && !(state.pending&&age>=15*MINUTE) && age<DAY) return {status:'idle'};
      directory=mkdtempSync(join(tmpdir(),'labbb-worker-'));
      const snapshot=join(directory,'snapshot.sqlite'), encrypted=join(directory,'snapshot.enc');
      await createLicenseSnapshot(source,snapshot);
      const seq=readSnapshotSequence(snapshot);
      encryptLicenseSnapshot(snapshot,encrypted,key);
      const bytes=readFileSync(encrypted);
      const checksum=digest(bytes);
      const object='licenses/'+new Date(at).toISOString().replace(/[:.]/g,'-')+'-'+seq+'-'+randomUUID()+'.enc';
      // Reserve worst-case transfer for this attempt before network I/O.
      // Failures are deliberately not refunded; remote outcome may be uncertain.
      if(budget&&!budget.reserve(bytes.length)) throw Error('Backup budget exhausted');
      await storage.put(object,bytes);
      const retrieved=await storage.get(object);
      if(!Buffer.isBuffer(retrieved)||digest(retrieved)!==checksum) throw Error('External backup readback mismatch');
      const confirmed=repository.recordVerifiedBackup({object,seq,confirmedAt:now(),bytes:bytes.length,checksum});
      if(!confirmed) throw Error('Checkpoint rejected');
      failures=0;retryAt=0;
      return {status:'confirmed',seq,object,checksum};
    } catch {
      failures++;
      retryAt=now()+Math.min(15*MINUTE,5000*2**Math.min(failures-1,8));
      try {onFailure({failures,retryAt});} catch { /* alerting must not stop retry */ }
      return {status:'failed',failures,retryAt};
    } finally {
      if(directory) rmSync(directory,{recursive:true,force:true});
      running=false;
    }
  }
  return {tick};
}
