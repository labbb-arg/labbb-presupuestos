// Production caller owns the repository and must await stop() before closing it.
export function startBackupScheduler(worker,{pollMs=5000,onResult=()=>{},onError=()=>{}}={}){
  if(!Number.isSafeInteger(pollMs)||pollMs<1000) throw Error('Invalid backup polling interval');
  if(typeof worker?.tick!=='function') throw Error('Backup worker required');
  let stopped=false,timer,active;
  function run(){
    if(stopped) return;
    active=Promise.resolve().then(()=>worker.tick()).then(result=>{
      try {onResult(result);} catch { /* observer failure cannot stop scheduler */ }
    }).catch(()=>{
      try {onError();} catch { /* no sensitive errors in logs */ }
    }).finally(()=>{
      active=undefined;
      if(!stopped) timer=setTimeout(run,pollMs);
    });
  }
  run();
  return {async stop(){stopped=true;clearTimeout(timer);await active;}};
}
