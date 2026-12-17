import {describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {openLicenseRepository} from '../server/license-sqlite.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {createLicenseCore} from '../server/license-core.mjs';
describe('verified backup catalog',()=>{
 it('persists metadata and prevents a duplicate or invalid object from advancing the checkpoint',()=>{
  const dir=mkdtempSync(join(tmpdir(),'labbb-catalog-')),file=join(dir,'licenses.sqlite');
  const repo=openLicenseRepository(file);
  try{
   const core=createLicenseCore(repo);
   core.issueVerifiedPurchase('catalog-first');
   const record={object:'licenses/2026-12-17T00-00-00-000Z-1-12345678-1234-1234-1234-123456789abc.enc',seq:1,confirmedAt:Date.now(),bytes:1024,checksum:'a'.repeat(64)};
   repo.recordVerifiedBackup(record);
   core.issueVerifiedPurchase('catalog-second');
   expect(()=>repo.recordVerifiedBackup({...record,seq:2})).toThrow();
   expect(repo.backupStatus()).toMatchObject({confirmedSeq:1,pending:1});
   expect(()=>repo.recordVerifiedBackup({...record,object:'../bad',seq:2})).toThrow();
   const reopened=openLicenseRepository(file);
   try{
    expect(reopened.listVerifiedBackups()).toEqual([{...record,verified:true}]);
    expect(reopened.backupCatalogTotals()).toEqual({copies:1,bytes:1024});
   }finally{reopened.close();}
  }finally{repo.close();rmSync(dir,{recursive:true,force:true});}
 });
});
