import { describe, it, expect, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createActivationServer } from '../server/activation-http.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { createLicenseCore } from '../server/license-core.mjs';
// @ts-expect-error Prototype JavaScript module lacks declarations.
import { openLicenseRepository } from '../server/license-sqlite.mjs';

const cleanups: (()=>Promise<void>)[]=[];
afterEach(async()=>{for(const cleanup of cleanups.splice(0)) await cleanup();});
async function setup(secureCookies=false, limits: {rateWindowMs?:number; activationLimit?:number; adminLimit?:number; sessionLimit?:number; clock?:()=>number} = {}) {
  const origin=secureCookies?'https://presupuestos.example.test':'http://localhost:5173';
  const secret=randomBytes(32).toString('base64url');
  const repository=openLicenseRepository(':memory:');
  const core=createLicenseCore(repository);
  const server:Server=createActivationServer(core,{adminSecret:secret,origin,secureCookies,...limits});
  cleanups.push(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));repository.close();});
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const address=server.address();
  if(!address||typeof address==='string') throw Error('Missing address');
  const url='http://127.0.0.1:'+address.port;
  const post=(path:string,body:unknown,headers:Record<string,string>={})=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...headers},body:JSON.stringify(body)});
  const admin={'Authorization':'Bearer '+secret};
  async function issue(reference='test-payment'){
    const res=await post('/api/admin/issue',{paymentReference:reference},admin);
    expect(res.status).toBe(201);
    return await res.json();
  }
  return {post,issue,admin,url,origin};
}
describe('activation API over real loopback HTTP',()=>{
  it('rejects missing and incorrect admin credentials',async()=>{
    const {post}=await setup();
    const cases: Record<string,string>[] = [{},{Authorization:'Bearer invalid'}];
    for(const headers of cases) {
      expect((await post('/api/admin/issue',{paymentReference:'test'},headers)).status).toBe(401);
      expect((await post('/api/admin/revoke',{id:'invalid'},headers)).status).toBe(401);
    }
  });
  it('rejects cross-origin requests even with a valid administrator secret',async()=>{
    const {post,admin}=await setup();
    expect((await post('/api/admin/issue',{paymentReference:'test'},{...admin,Origin:'https://other.example'})).status).toBe(403);
    expect((await post('/api/activate',{code:'invalid'},{Origin:'https://other.example'})).status).toBe(403);
  });
  it('activates once, uses a protected cookie and supports server-side revocation',async()=>{
    const {post,issue,admin}=await setup(true);
    const purchase=await issue();
    const response=await post('/api/activate',{code:purchase.activationCode});
    expect(response.status).toBe(200);
    const cookie=response.headers.get('set-cookie')!;
    expect(cookie).toContain('__Host-labbb_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('; Secure');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(await response.json())).toEqual(['expires']);
    const headers={Cookie:cookie.split(';')[0]};
    expect((await post('/api/session',{},headers)).status).toBe(200);
    expect((await post('/api/activate',{code:purchase.activationCode})).status).toBe(401);
    expect((await post('/api/admin/revoke',{id:purchase.id},admin)).status).toBe(200);
    expect((await post('/api/session',{},headers)).status).toBe(401);
  });
  it('rejects extra customer fields, wrong media type and oversized payloads',async()=>{
    const {post,admin}=await setup();
    expect((await post('/api/admin/issue',{paymentReference:'test',customer:'private'},admin)).status).toBe(400);
    expect((await post('/api/activate',{code:'invalid'},{'Content-Type':'text/plain'})).status).toBe(415);
    expect((await post('/api/activate',{code:'x'.repeat(5000)})).status).toBe(413);
  });
  it('rejects malformed JSON, unknown paths and requests without an allowed origin',async()=>{
    const {post,url,origin}=await setup();
    expect((await fetch(url+'/api/activate',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{'})).status).toBe(400);
    expect((await post('/api/unknown',{})).status).toBe(404);
    expect((await fetch(url+'/api/session',{method:'POST'})).status).toBe(403);
    expect((await fetch(url+'/api/session')).status).toBe(405);
  });
  it('allows exactly one of two concurrent HTTP activation requests',async()=>{
    const {post,issue}=await setup();
    const p=await issue();
    const results=await Promise.all([post('/api/activate',{code:p.activationCode}),post('/api/activate',{code:p.activationCode})]);
    expect(results.map(r=>r.status).sort()).toEqual([200,401]);
  });
});

describe('bounded activation API request limits',()=>{
  it('blocks excess activation attempts and resets at the configured boundary',async()=>{
    let time=1000;
    const {post}=await setup(false,{activationLimit:2,rateWindowMs:60000,clock:()=>time});
    for(let i=0;i<2;i++) expect((await post('/api/activate',{code:'invalid'})).status).toBe(401);
    const blocked=await post('/api/activate',{code:'invalid'});
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    time+=59999;
    expect((await post('/api/activate',{code:'invalid'})).status).toBe(429);
    time+=1;
    expect((await post('/api/activate',{code:'invalid'})).status).toBe(401);
  });
  it('keeps activation and session request budgets independent',async()=>{
    const {post,issue}=await setup(false,{activationLimit:1,sessionLimit:2});
    const p=await issue();
    const response=await post('/api/activate',{code:p.activationCode});
    expect(response.status).toBe(200);
    const headers={Cookie:response.headers.get('set-cookie')!.split(';')[0]};
    expect((await post('/api/activate',{code:'invalid'})).status).toBe(429);
    for(let i=0;i<2;i++) expect((await post('/api/session',{},headers)).status).toBe(200);
    expect((await post('/api/session',{},headers)).status).toBe(429);
  });
  it('limits unauthorized administrative attempts independently',async()=>{
    const {post}=await setup(false,{adminLimit:2});
    for(let i=0;i<2;i++) expect((await post('/api/admin/issue',{paymentReference:'test'})).status).toBe(401);
    expect((await post('/api/admin/revoke',{id:'invalid'})).status).toBe(429);
    expect((await post('/api/activate',{code:'invalid'})).status).toBe(401);
  });
});
