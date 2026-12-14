import {describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {openLicenseRepository} from '../server/license-sqlite.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {createBackupHealth} from '../server/backup-health.mjs';
describe('backup health',()=>{
 it('persists and escalates usage alerts, and clears them after month rollover',()=>{
  const dir=mkdtempSync(join(tmpdir(),'labbb-health-')),file=join(dir,'licenses.sqlite');
  const repo=openLicenseRepository(file);
  let now=Date.now();
  const h=createBackupHealth(file,{now:()=>now});
  const budget={attempts:0,maxAttempts:100,uploadBytes:70,maxUploadBytes:100,readBytes:0,maxReadBytes:100};
  const backup={confirmedAt:now,criticalPending:0};
  try{
   const first=h.evaluate({budget,backup,result:{status:'confirmed'}});
   expect(first).toMatchObject([{code:'backup_budget',level:70,firstAt:now}]);
   now+=1000;
   expect(h.evaluate({budget,backup})).toEqual(first);
   expect(h.evaluate({budget:{...budget,uploadBytes:95},backup})).toMatchObject([{code:'backup_budget',level:95,firstAt:first[0].firstAt}]);
   const reopened=createBackupHealth(file);
   try{expect(reopened.list()).toHaveLength(1);}finally{reopened.close();}
   expect(h.evaluate({budget:{...budget,uploadBytes:0},backup})).toEqual([]);
  }finally{h.close();repo.close();rmSync(dir,{recursive:true,force:true});}
 });
 it('keeps failure alert during retry and clears after confirmed backup',()=>{
  const dir=mkdtempSync(join(tmpdir(),'labbb-health-')),file=join(dir,'licenses.sqlite');
  const repo=openLicenseRepository(file),h=createBackupHealth(file);
  const budget={attempts:0,maxAttempts:100,uploadBytes:0,maxUploadBytes:100,readBytes:0,maxReadBytes:100};
  const backup={confirmedAt:Date.now(),criticalPending:0};
  try{
   expect(h.evaluate({budget,backup,result:{status:'failed'}})).toMatchObject([{code:'backup_failure'}]);
   expect(h.evaluate({budget,backup,result:{status:'retry'}})).toMatchObject([{code:'backup_failure'}]);
   expect(h.evaluate({budget,backup,result:{status:'confirmed'}})).toEqual([]);
  }finally{h.close();repo.close();rmSync(dir,{recursive:true,force:true});}
 });
});
