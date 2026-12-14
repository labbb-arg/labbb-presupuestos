import { describe,it,expect,vi } from 'vitest';
import { mkdtempSync,writeFileSync,chmodSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createR2BackupRuntime } from '../server/backup-r2-config.mjs';
function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'labbb-r2-config-'));
 const access=join(dir,'access'),secret=join(dir,'secret');
 writeFileSync(access,'a'.repeat(32),{mode:0o600});
 writeFileSync(secret,'b'.repeat(64),{mode:0o600});
 const configure=vi.fn(),destroy=vi.fn();
 class Client {
  constructor(config:unknown){configure(config);}
  send=vi.fn();
  destroy=destroy;
 }
 class Command {constructor(public input:unknown){}}
 const sdk={S3Client:Client,PutObjectCommand:Command,GetObjectCommand:Command};
 const env={LABBB_R2_ACCOUNT_ID:'a'.repeat(32),LABBB_R2_BUCKET:'labbb-private-backups',LABBB_R2_ACCESS_KEY_FILE:access,LABBB_R2_SECRET_KEY_FILE:secret};
 return {dir,env,sdk,configure,destroy,secret};
}
describe('R2 private runtime configuration',()=>{
 it('uses explicit private credentials, fixed TLS endpoint and no default credential chain',()=>{
  const f=fixture();
  try {
   const runtime=createR2BackupRuntime({sdk:f.sdk,env:f.env});
   expect(f.configure).toHaveBeenCalledWith(expect.objectContaining({region:'auto',endpoint:'https://'+'a'.repeat(32)+'.r2.cloudflarestorage.com',credentials:{accessKeyId:'a'.repeat(32),secretAccessKey:'b'.repeat(64)},maxAttempts:2}));
   runtime.close();expect(f.destroy).toHaveBeenCalledOnce();
  } finally {rmSync(f.dir,{recursive:true,force:true});}
 });
 it('rejects endpoint injection and credentials accessible to other users',()=>{
  const f=fixture();
  try {
   expect(()=>createR2BackupRuntime({sdk:f.sdk,env:{...f.env,LABBB_R2_ACCOUNT_ID:'evil.example'}})).toThrow();
   chmodSync(f.secret,0o644);
   expect(()=>createR2BackupRuntime({sdk:f.sdk,env:f.env})).toThrow();
   expect(f.configure).not.toHaveBeenCalled();
  } finally {rmSync(f.dir,{recursive:true,force:true});}
 });
});
