import { DatabaseSync, backup } from 'node:sqlite';
import { openSync, closeSync, chmodSync, unlinkSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';

export function verifyLicenseSnapshot(filename) {
  if (!lstatSync(filename).isFile()) throw Error('Snapshot must be a regular file');
  const db=new DatabaseSync(filename,{readOnly:true});
  try {
    const checks=db.prepare('PRAGMA integrity_check').all();
    if(checks.length!==1||checks[0].integrity_check!=='ok') throw Error('Snapshot integrity check failed');
    if(db.prepare('PRAGMA foreign_key_check').all().length) throw Error('Snapshot foreign key check failed');
    for(const table of ['licenses','sessions','license_recoveries']){
      if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table)) throw Error('Snapshot schema incomplete');
    }
    return {licenses:db.prepare('SELECT COUNT(*) AS n FROM licenses').get().n,sessions:db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n};
  } finally {db.close();}
}
export function readSnapshotSequence(filename) {
  verifyLicenseSnapshot(filename);
  const db=new DatabaseSync(filename,{readOnly:true});
  try {
    const row=db.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM backup_events').get();
    return row.seq;
  } finally {db.close();}
}
export async function createLicenseSnapshot(source,destination) {
  if(resolve(source)===resolve(destination)) throw Error('Source and destination must differ');
  if(!lstatSync(source).isFile()) throw Error('Source must be a regular file');
  // Reserve a new private file; never overwrite an existing backup.
  const fd=openSync(destination,'wx',0o600);closeSync(fd);
  let db;
  try {
    db=new DatabaseSync(source,{readOnly:true});
    await backup(db,destination);
    chmodSync(destination,0o600);
    return verifyLicenseSnapshot(destination);
  } catch(error) {
    unlinkSync(destination);
    throw error;
  } finally {db?.close();}
}
