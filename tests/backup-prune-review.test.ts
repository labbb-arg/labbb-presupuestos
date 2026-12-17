import {describe,it,expect,vi} from 'vitest';
import {randomBytes} from 'node:crypto';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {reviewBackupPruning} from '../server/backup-prune-review.mjs';
describe('non-destructive retention review',()=>{
 it('blocks all deletion candidates when a protected object is missing or corrupt',async()=>{
  const now=Date.UTC(2026,11,17);
  const records=Array.from({length:40},(_,i)=>({object:'licenses/test-'+i+'.enc',seq:40-i,confirmedAt:now-i*86400000,verified:true,bytes:10,checksum:'a'.repeat(64)}));
  const get=vi.fn(async()=>{throw Error('missing');});
  const result=await reviewBackupPruning({repository:{listVerifiedBackups:()=>records},storage:{get},key:randomBytes(32),budget:{reserve:()=>true},now});
  expect(result.status).toBe('blocked');
  expect(result.candidates).toEqual([]);
  expect(get).toHaveBeenCalledOnce();
 });
 it('does not request any remote object when nothing is eligible for pruning',async()=>{
  const now=Date.UTC(2026,11,17);
  const get=vi.fn();
  const result=await reviewBackupPruning({repository:{listVerifiedBackups:()=>[]},storage:{get},key:randomBytes(32),now});
  expect(result.status).toBe('nothing-to-prune');
  expect(get).not.toHaveBeenCalled();
 });
});
