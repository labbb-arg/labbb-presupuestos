import { DatabaseSync } from 'node:sqlite';
const MINUTE=60000;
export function createBackupHealth(filename,{now=Date.now}={}){
 const db=new DatabaseSync(filename);
 db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS backup_alerts (code TEXT PRIMARY KEY, level INTEGER NOT NULL, first_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, resolved_at INTEGER) STRICT;");
 const active=db.prepare('SELECT code,level,first_at AS firstAt,updated_at AS updatedAt FROM backup_alerts WHERE resolved_at IS NULL ORDER BY level DESC,code');
 const upsert=db.prepare(`INSERT INTO backup_alerts VALUES (?,?,?,?,NULL) ON CONFLICT(code) DO UPDATE SET level=excluded.level, first_at=CASE WHEN backup_alerts.resolved_at IS NOT NULL THEN excluded.first_at ELSE backup_alerts.first_at END,updated_at=excluded.updated_at,resolved_at=NULL WHERE backup_alerts.resolved_at IS NOT NULL OR backup_alerts.level!=excluded.level`);
 const resolve=db.prepare('UPDATE backup_alerts SET resolved_at=? WHERE code=? AND resolved_at IS NULL');
 const oldest=db.prepare("SELECT MIN(created_at) AS oldest FROM backup_events WHERE seq>(SELECT confirmed_seq FROM backup_checkpoint WHERE singleton=1) AND kind!='renewal'");
 function evaluate({budget,backup,result}){
  const at=now(), desired=new Map();
  const ratio=Math.max(budget.attempts/budget.maxAttempts,budget.uploadBytes/budget.maxUploadBytes,budget.readBytes/budget.maxReadBytes);
  const threshold=[100,95,85,70].find(n=>ratio>=n/100);
  if(threshold) desired.set('backup_budget',threshold);
  if(result?.status==='failed') desired.set('backup_failure',95);
  else if(result?.status==='retry'||!result) {
   const previous=active.all().find(a=>a.code==='backup_failure');
   if(previous) desired.set(previous.code,previous.level);
  }
  const age=oldest.get().oldest;
  if(backup.criticalPending>0&&age!==null&&at-age>=5*MINUTE) desired.set('critical_backup_delayed',at-age>=15*MINUTE?100:95);
  if(backup.confirmedAt===null||at-backup.confirmedAt>=25*60*MINUTE) desired.set('backup_stale',95);
  db.exec('BEGIN IMMEDIATE');
  try {
   const before=active.all();
   for(const [code,level] of desired) upsert.run(code,level,at,at);
   for(const row of before) if(!desired.has(row.code)) resolve.run(at,row.code);
   db.exec('COMMIT');
  } catch(error){db.exec('ROLLBACK');throw error;}
  return active.all();
 }
 return {evaluate,list(){return active.all();},close(){db.close();}};
}
