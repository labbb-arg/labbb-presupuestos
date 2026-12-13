import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, generateKeyPairSync } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { openLicenseRepository } from '../server/license-sqlite.mjs';
import { createLicenseCore } from '../server/license-core.mjs';
import { createActivationServer } from '../server/activation-http.mjs';
import { createOfflineGrantSigner } from '../server/offline-grant.mjs';
const dir=mkdtempSync(join(tmpdir(),'labbb-load-'));
const repo=openLicenseRepository(join(dir,'licenses.sqlite'));
const core=createLicenseCore(repo);
const origin='http://localhost:4178';
const {privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const server=createActivationServer(core,{adminSecret:randomBytes(32).toString('base64url'),origin,secureCookies:false,sessionLimit:10000,offlineGrantSigner:createOfflineGrantSigner(privateKey.export({type:'pkcs8',format:'pem'}),origin)});
try {
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port+'/api/session';
  const sessions=Array.from({length:1000},(_,i)=>core.redeem(core.issueVerifiedPurchase('synthetic-'+i).activationCode).session);
  for(const count of [100,500,1000]){
    const durations=[]; const statuses={}; let cursor=0;
    const cpu=process.cpuUsage(); const rssBefore=process.memoryUsage().rss; const start=performance.now();
    await Promise.all(Array.from({length:Math.min(50,count)},async()=>{
      while(cursor<count){
        const index=cursor++;const at=performance.now();
        try {
          const response=await fetch(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'labbb_session_dev='+sessions[index]},body:'{}',signal:AbortSignal.timeout(10000)});
          const body=await response.json();
          const status=response.status===200&&(!body.active||!body.offlineGrant)?'invalid-body':String(response.status);
          statuses[status]=(statuses[status]||0)+1;
        } catch {statuses.error=(statuses.error||0)+1;}
        durations.push(performance.now()-at);
      }
    }));
    const elapsed=performance.now()-start;
    const usage=process.cpuUsage(cpu);
    durations.sort((a,b)=>a-b);
    const percentile=p=>Number(durations[Math.ceil(p*durations.length)-1].toFixed(2));
    console.log('LOAD_RESULT',JSON.stringify({buyers:count,concurrency:50,statuses,p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),elapsedMs:Math.round(elapsed),requestsPerSecond:Math.round(count*1000/elapsed),cpuMs:Math.round((usage.user+usage.system)/1000),rssBeforeBytes:rssBefore,rssAfterBytes:process.memoryUsage().rss}));
    if(statuses['200']!==count) throw Error('Load benchmark returned failed requests');
  }
} finally {
  await new Promise(resolve=>server.close(resolve));
  repo.close();rmSync(dir,{recursive:true,force:true});
}
