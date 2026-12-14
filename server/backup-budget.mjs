import { DatabaseSync } from 'node:sqlite';
// Use the dedicated private license database. Counters are an application-side
// guard, not a provider billing cap; retained storage is measured separately.
export function createBackupBudget(filename,{maxAttempts=10000,maxUploadBytes=2_000_000_000,maxReadBytes=2_000_000_000,now=Date.now}={}){
  for(const n of [maxAttempts,maxUploadBytes,maxReadBytes]) if(!Number.isSafeInteger(n)||n<1) throw Error('Invalid backup budget');
  const db=new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS backup_usage(month TEXT PRIMARY KEY, attempts INTEGER NOT NULL, upload_bytes INTEGER NOT NULL, read_bytes INTEGER NOT NULL) STRICT;');
  const init=db.prepare('INSERT OR IGNORE INTO backup_usage VALUES (?,0,0,0)');
  const get=db.prepare('SELECT attempts,upload_bytes AS uploadBytes,read_bytes AS readBytes FROM backup_usage WHERE month=?');
  const reserve=db.prepare('UPDATE backup_usage SET attempts=attempts+1, upload_bytes=upload_bytes+?, read_bytes=read_bytes+? WHERE month=? AND attempts<? AND upload_bytes<=? AND read_bytes<=?');
  const month=()=>new Date(now()).toISOString().slice(0,7);
  return {
    reserve(bytes){
      if(!Number.isSafeInteger(bytes)||bytes<1||bytes>maxUploadBytes||bytes>maxReadBytes) return false;
      const period=month();
      db.exec('BEGIN IMMEDIATE');
      try {
        init.run(period);
        const result=reserve.run(bytes,bytes,period,maxAttempts,maxUploadBytes-bytes,maxReadBytes-bytes);
        db.exec('COMMIT');
        return result.changes===1;
      } catch(error){db.exec('ROLLBACK');throw error;}
    },
    status(){return {month:month(),...(get.get(month())||{attempts:0,uploadBytes:0,readBytes:0}),maxAttempts,maxUploadBytes,maxReadBytes};},
    close(){db.close();}
  };
}
