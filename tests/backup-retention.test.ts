import {describe,it,expect} from 'vitest';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {planBackupRetention} from '../server/backup-retention.mjs';
const now=Date.UTC(2026,11,17,12);
const day=86400000;
const record=(age:number,seq:number)=>({object:'licenses/test-'+seq+'.enc',confirmedAt:now-age*day,seq,verified:true});
describe('backup retention planning',()=>{
 it('keeps recent activity, daily weekly and monthly recovery points',()=>{
  const records=Array.from({length:110},(_,i)=>record(i,110-i));
  records.push(record(0.01,111),record(0.02,112));
  const result=planBackupRetention(records,{now});
  for(const seq of [110,109,108,107,106,105,104,111,112]) expect(result.keep).toContain('licenses/test-'+seq+'.enc');
  expect(result.keep).toContain('licenses/test-93.enc'); // November 30
  expect(result.keep).toContain('licenses/test-63.enc'); // October 31
  expect(result.candidates.length).toBeGreaterThan(0);
  expect(new Set([...result.keep,...result.candidates]).size).toBe(records.length);
  expect(result.keep.some((key:string)=>result.candidates.includes(key))).toBe(false);
 });
 it('preserves minimum recoverable copies and the highest sequence',()=>{
  const records=[record(0,1),record(1,2),record(80,99)];
  expect(planBackupRetention(records,{now}).candidates).toEqual([]);
  const more=[...records,...Array.from({length:20},(_,i)=>record(i+2,i+3))];
  expect(planBackupRetention(more,{now}).keep).toContain('licenses/test-99.enc');
 });
 it('fails closed for duplicate, unverified or future-dated records',()=>{
  const a=record(0,1);
  expect(()=>planBackupRetention([a,a],{now})).toThrow();
  expect(()=>planBackupRetention([{...a,verified:false}],{now})).toThrow();
  expect(()=>planBackupRetention([record(-1,2)],{now})).toThrow();
 });
});
