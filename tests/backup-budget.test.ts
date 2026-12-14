import { describe,it,expect } from 'vitest';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createBackupBudget } from '../server/backup-budget.mjs';
describe('backup transfer budget',()=>{
 it('persists reservations across connections and resets by UTC month',()=>{
  const dir=mkdtempSync(join(tmpdir(),'labbb-budget-'));
  let now=Date.UTC(2026,11,14);
  const options={maxAttempts:3,maxUploadBytes:100,maxReadBytes:100,now:()=>now};
  const file=join(dir,'budget.sqlite');
  const a=createBackupBudget(file,options),b=createBackupBudget(file,options);
  try {
   expect(a.reserve(60)).toBe(true);
   expect(b.reserve(41)).toBe(false);
   expect(b.reserve(40)).toBe(true);
   expect(a.reserve(1)).toBe(false);
   expect(a.status()).toMatchObject({attempts:2,uploadBytes:100,readBytes:100});
   now=Date.UTC(2027,0,1);
   expect(b.reserve(1)).toBe(true);
   expect(a.status()).toMatchObject({month:'2027-01',attempts:1,uploadBytes:1});
  }finally{a.close();b.close();rmSync(dir,{recursive:true,force:true});}
 });
 it('rejects attempts after request budget even if byte capacity remains',()=>{
  const b=createBackupBudget(':memory:',{maxAttempts:1,maxUploadBytes:100,maxReadBytes:100});
  try{expect(b.reserve(1)).toBe(true);expect(b.reserve(1)).toBe(false);expect(b.reserve(-1)).toBe(false);}finally{b.close();}
 });
});
