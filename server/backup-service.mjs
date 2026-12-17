import { createBackupBudget } from './backup-budget.mjs';
import { createBackupHealth } from './backup-health.mjs';
import { createBackupWorker } from './backup-worker.mjs';
import { startBackupScheduler } from './backup-scheduler.mjs';

// One service per license database. Caller must stop before closing repository.
// Storage must be injected explicitly; there is no local fallback posing as external.
export function createBackupService({repository,source,key,storage,now=Date.now,budgetLimits={},onError=()=>{}}){
  const budget=createBackupBudget(source,{...budgetLimits,now});
  let health;
  try {
    health=createBackupHealth(source,{now});
    const worker=createBackupWorker({repository,source,key,storage,budget,now});
    let scheduler,closing,closed=false,active,monitoringError=false;
    function tick(){
      if(closed||closing) throw Error('Backup service closed');
      if(active) return active;
      active=(async()=>{
        try {
          const result=await worker.tick();
          health.evaluate({budget:budget.status(),backup:repository.backupStatus(),result});
          monitoringError=false;
          return result;
        } catch(error) {
          monitoringError=true;
          try {onError();} catch {}
          throw error;
        }
      })().finally(()=>{active=undefined;});
      return active;
    }
    return {
      tick,
      start({pollMs=5000}={}){
        if(closed||closing||scheduler) throw Error('Backup scheduler unavailable');
        scheduler=startBackupScheduler({tick},{pollMs});
      },
      overview(){
        if(closed||closing) throw Error('Backup service closed');
        const alerts=health.list();
        if(monitoringError) alerts.push({code:'backup_monitoring_error',level:100});
        return {backup:repository.backupStatus(),budget:budget.status(),alerts,catalog:repository.backupCatalogTotals()};
      },
      close(){
        if(!closing) closing=(async()=>{
          await scheduler?.stop();
          try {await active;} catch {}
          closed=true;
          try {health.close();} finally {budget.close();}
        })();
        return closing;
      }
    };
  } catch(error){try{health?.close();}finally{budget.close();}throw error;}
}
