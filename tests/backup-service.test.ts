import {describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {openLicenseRepository} from '../server/license-sqlite.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {createLicenseCore} from '../server/license-core.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {createBackupService} from '../server/backup-service.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import {decryptLicenseSnapshot} from '../server/backup-encryption.mjs';
describe('integrated backup service',()=>{
 it('keeps failed operations pending, retries, confirms catalog and restores a valid license',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'labbb-service-')),source=join(dir,'licenses.sqlite');
  const repo=openLicenseRepository(source),core=createLicenseCore(repo);
  let now=Date.now(),fail=true;
  const objects=new Map<string,Buffer>(),key=randomBytes(32);
  const purchase=core.issueVerifiedPurchase('service-test');
  const session=core.redeem(purchase.activationCode);
  const service=createBackupService({repository:repo,source,key,now:()=>now,storage:{
   async put(name:string,bytes:Buffer){if(fail)throw Error('offline');objects.set(name,Buffer.from(bytes));},
   async get(name:string){return objects.get(name);}
  }});
  try {
   expect((await service.tick()).status).toBe('failed');
   expect(service.overview().backup).toMatchObject({pending:2,confirmedSeq:0});
   expect(service.overview().alerts.map((a:{code:string})=>a.code)).toContain('backup_failure');
   expect(service.overview().budget.attempts).toBe(1);
   fail=false;now+=5000;
   const result=await service.tick();
   expect(result.status).toBe('confirmed');
   expect(service.overview()).toMatchObject({backup:{pending:0,confirmedSeq:2},budget:{attempts:2},catalog:{copies:1},alerts:[]});
   const encrypted=join(dir,'remote.enc'),restored=join(dir,'restored.sqlite');
   writeFileSync(encrypted,objects.get(result.object)!);
   decryptLicenseSnapshot(encrypted,restored,key);
   const restoredRepo=openLicenseRepository(restored);
   try{expect(createLicenseCore(restoredRepo).verify(session.session)).toBe(true);}finally{restoredRepo.close();}
   expect((await service.tick()).status).toBe('idle');
  }finally{await service.close();repo.close();rmSync(dir,{recursive:true,force:true});}
 });
});
