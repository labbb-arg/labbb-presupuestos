import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decryptLicenseSnapshot } from './backup-encryption.mjs';
import { readSnapshotSequence } from './license-backup.mjs';
import { planBackupRetention } from './backup-retention.mjs';

// Review only. Never delete objects. A distinct authorized maintenance process
// must revalidate the catalog, remote inventory and retention locks before deletion.
export async function reviewBackupPruning({repository,storage,key,budget,now=Date.now()}){
  const records=repository.listVerifiedBackups();
  const plan=planBackupRetention(records,{now});
  if(!plan.candidates.length) return {status:'nothing-to-prune',...plan};
  if(plan.keep.length<3) return {status:'blocked',reason:'minimum-copies',keep:plan.keep,candidates:[]};
  const directory=mkdtempSync(join(tmpdir(),'labbb-retention-review-'));
  try {
    for(const [i,object] of plan.keep.entries()){
      const record=records.find(x=>x.object===object);
      if(!budget||!budget.reserve(record.bytes)) throw Error('Review budget unavailable');
      const bytes=await storage.get(object);
      if(!Buffer.isBuffer(bytes)||bytes.length!==record.bytes||createHash('sha256').update(bytes).digest('hex')!==record.checksum) throw Error('Retained object verification failed');
      const encrypted=join(directory,i+'.enc'), restored=join(directory,i+'.sqlite');
      writeFileSync(encrypted,bytes,{flag:'wx',mode:0o600});
      decryptLicenseSnapshot(encrypted,restored,key);
      if(readSnapshotSequence(restored)!==record.seq) throw Error('Retained snapshot sequence mismatch');
      rmSync(encrypted);rmSync(restored);
    }
    // Reject a stale plan if the catalog changed during network verification.
    if(JSON.stringify(repository.listVerifiedBackups())!==JSON.stringify(records)) throw Error('Catalog changed during review');
    return {status:'reviewed',...plan};
  } catch {
    return {status:'blocked',reason:'verification-failed',keep:plan.keep,candidates:[]};
  } finally {rmSync(directory,{recursive:true,force:true});}
}
