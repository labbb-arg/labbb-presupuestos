import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, lstatSync, unlinkSync } from 'node:fs';
import { verifyLicenseSnapshot } from './license-backup.mjs';

const MAGIC=Buffer.from('LABBB-BACKUP-V1\n');
const MAX_BYTES=128*1024*1024;
function requireKey(key) {
  if(!Buffer.isBuffer(key)||key.length!==32) throw Error('A separate 32-byte backup key is required');
}
function readBounded(filename,max) {
  const stat=lstatSync(filename);
  if(!stat.isFile()||stat.size>max) throw Error('Invalid backup file or size');
  const data=readFileSync(filename);
  if(data.length>max) throw Error('Backup exceeds size limit');
  return data;
}
export function encryptLicenseSnapshot(source,destination,key) {
  requireKey(key);
  verifyLicenseSnapshot(source);
  const raw=readBounded(source,MAX_BYTES);
  const nonce=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(MAGIC);
  const ciphertext=Buffer.concat([cipher.update(raw),cipher.final()]);
  const output=Buffer.concat([MAGIC,nonce,cipher.getAuthTag(),ciphertext]);
  writeFileSync(destination,output,{flag:'wx',mode:0o600});
}
export function decryptLicenseSnapshot(source,destination,key) {
  requireKey(key);
  const input=readBounded(source,MAX_BYTES+MAGIC.length+28);
  if(input.length<=MAGIC.length+28||!input.subarray(0,MAGIC.length).equals(MAGIC)) throw Error('Invalid encrypted backup format');
  const nonce=input.subarray(MAGIC.length,MAGIC.length+12);
  const tag=input.subarray(MAGIC.length+12,MAGIC.length+28);
  const decipher=createDecipheriv('aes-256-gcm',key,nonce);
  decipher.setAAD(MAGIC);decipher.setAuthTag(tag);
  // Authenticate the complete backup before writing plaintext.
  const plaintext=Buffer.concat([decipher.update(input.subarray(MAGIC.length+28)),decipher.final()]);
  writeFileSync(destination,plaintext,{flag:'wx',mode:0o600});
  try {return verifyLicenseSnapshot(destination);}
  catch(error){unlinkSync(destination);throw error;}
}
