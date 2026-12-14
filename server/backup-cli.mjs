import { mkdtempSync, rmSync, readFileSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLicenseSnapshot } from './license-backup.mjs';
import { encryptLicenseSnapshot, decryptLicenseSnapshot } from './backup-encryption.mjs';

process.umask(0o077);
async function main(){
  const [action,source,destination,...extra]=process.argv.slice(2);
  if(!['backup','restore'].includes(action)||!source||!destination||extra.length) throw Error('Usage: backup-cli.mjs backup|restore SOURCE DESTINATION');
  const keyFile=process.env.LABBB_BACKUP_KEY_FILE;
  if(!keyFile) throw Error('Missing backup key file');
  const stat=lstatSync(keyFile);
  if(!stat.isFile()||stat.size!==32||(stat.mode&0o077)!==0) throw Error('Backup key must be a private 32-byte regular file');
  const key=readFileSync(keyFile);
  try {
    if(action==='restore'){
      const counts=decryptLicenseSnapshot(source,destination,key);
      console.log('RESTORE_OK',JSON.stringify(counts));
      return;
    }
    const directory=mkdtempSync(join(tmpdir(),'labbb-private-backup-'));
    try {
      const snapshot=join(directory,'snapshot.sqlite');
      const counts=await createLicenseSnapshot(source,snapshot);
      encryptLicenseSnapshot(snapshot,destination,key);
      // Authenticate and verify the encrypted copy before reporting success.
      const recovered=decryptLicenseSnapshot(destination,join(directory,'verification.sqlite'),key);
      if(recovered.licenses!==counts.licenses||recovered.sessions!==counts.sessions) throw Error('Backup count mismatch');
      console.log('BACKUP_OK',JSON.stringify(counts));
    } finally {rmSync(directory,{recursive:true,force:true});}
  } finally {key.fill(0);}
}
try {await main();}
catch {console.error('Backup or restore failed. No existing database should be overwritten. Review private paths, permissions, key and file integrity.');process.exitCode=1;}
