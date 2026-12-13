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
async function setup(secureCookies=false, limits: {rateWindowMs?:number; activationLimit?:number; adminLimit?:number; sessionLimit?:number; perSessionLimit?:number; maxSessionBuckets?:number; clock?:()=>number} = {}) {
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

describe('administrative license listing',()=>{
  it('requires administrator credentials and rejects foreign origins',async()=>{
    const {post,admin}=await setup();
    expect((await post('/api/admin/list',{})).status).toBe(401);
    expect((await post('/api/admin/list',{}, {...admin,Origin:'https://other.example'})).status).toBe(403);
  });
  it('lists license states without exposing codes, hashes or sessions',async()=>{
    const {post,issue,admin}=await setup();
    const a=await issue('purchase-a');
    const b=await issue('purchase-b');
    const c=await issue('purchase-c');
    await post('/api/activate',{code:b.activationCode});
    await post('/api/admin/revoke',{id:c.id},admin);
    const response=await post('/api/admin/list',{},admin);
    expect(response.status).toBe(200);
    const {licenses}=await response.json();
    expect(licenses.map((l:{status:string})=>l.status)).toEqual(['revoked','activated','pending']);
    expect(licenses.map((l:{id:string})=>l.id)).toEqual([c.id,b.id,a.id]);
    for(const license of licenses) expect(Object.keys(license).sort()).toEqual(['activationExpires','id','paymentReference','redeemedAt','revokedAt','status']);
    expect(JSON.stringify(licenses)).not.toContain(a.activationCode);
  });
  it('validates pagination and returns bounded pages',async()=>{
    const {post,issue,admin}=await setup();
    await issue('purchase-a');
    const b=await issue('purchase-b');
    const result=await post('/api/admin/list',{limit:1,offset:0},admin);
    expect((await result.json()).licenses.map((l:{id:string})=>l.id)).toEqual([b.id]);
    for(const body of [{limit:101},{offset:-1},{limit:1.5},{limit:'1'},{unexpected:true}])
      expect((await post('/api/admin/list',body,admin)).status).toBe(400);
  });
});

describe('verified purchase recovery',()=>{
  it('requires admin authorization and explicit buyer verification',async()=>{
    const {post,issue,admin}=await setup();
    const p=await issue();
    const body={id:p.id,verifiedOriginalBuyer:true};
    expect((await post('/api/admin/recover',body)).status).toBe(401);
    expect((await post('/api/admin/recover',body,{...admin,Origin:'https://other.example'})).status).toBe(403);
    for(const invalid of [{id:p.id},{id:p.id,verifiedOriginalBuyer:false},{...body,extra:true}])
      expect((await post('/api/admin/recover',invalid,admin)).status).toBe(400);
  });
  it('replaces credentials without duplicating purchases and invalidates earlier sessions',async()=>{
    const {post,issue,admin}=await setup();
    const p=await issue();
    const old=await post('/api/activate',{code:p.activationCode});
    const oldCookie={Cookie:old.headers.get('set-cookie')!.split(';')[0]};
    expect((await post('/api/session',{},oldCookie)).status).toBe(200);
    const recovered=await post('/api/admin/recover',{id:p.id,verifiedOriginalBuyer:true},admin);
    expect(recovered.status).toBe(200);
    const next=await recovered.json();
    expect(next.id).toBe(p.id);
    expect(next.activationCode).not.toBe(p.activationCode);
    expect((await post('/api/session',{},oldCookie)).status).toBe(401);
    expect((await post('/api/activate',{code:p.activationCode})).status).toBe(401);
    const list=await post('/api/admin/list',{},admin);
    const {licenses}=await list.json();
    expect(licenses).toHaveLength(1);
    expect(licenses[0]).toMatchObject({id:p.id,paymentReference:'test-payment',status:'pending'});
    const fresh=await post('/api/activate',{code:next.activationCode});
    expect(fresh.status).toBe(200);
    expect((await post('/api/session',{},{Cookie:fresh.headers.get('set-cookie')!.split(';')[0]})).status).toBe(200);
    expect((await post('/api/activate',{code:next.activationCode})).status).toBe(401);
  });
  it('replaces unused codes and refuses revoked or nonexistent licenses',async()=>{
    const {post,issue,admin}=await setup();
    const p=await issue();
    const recovered=await post('/api/admin/recover',{id:p.id,verifiedOriginalBuyer:true},admin);
    expect(recovered.status).toBe(200);
    expect((await post('/api/activate',{code:p.activationCode})).status).toBe(401);
    await post('/api/admin/revoke',{id:p.id},admin);
    expect((await post('/api/admin/recover',{id:p.id,verifiedOriginalBuyer:true},admin)).status).toBe(409);
    expect((await post('/api/admin/recover',{id:'00000000-0000-4000-8000-000000000000',verifiedOriginalBuyer:true},admin)).status).toBe(409);
  });
});

describe('session renewal HTTP contract',()=>{
  it('refreshes the secure cookie without exposing the credential in JSON',async()=>{
    const {post,issue}=await setup(true);
    const p=await issue();
    const activated=await post('/api/activate',{code:p.activationCode});
    const original=activated.headers.get('set-cookie')!.split(';')[0];
    const response=await post('/api/session',{}, {Cookie:original});
    expect(response.status).toBe(200);
    const renewed=response.headers.get('set-cookie')!;
    expect(renewed.split(';')[0]).toBe(original);
    expect(renewed).toContain('HttpOnly');
    expect(renewed).toContain('SameSite=Strict');
    expect(renewed).toContain('; Secure');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({active:true});
    const rejected=await post('/api/session',{}, {Cookie:original+'; '+original});
    expect(rejected.status).toBe(401);
    expect(rejected.headers.get('set-cookie')).toBeNull();
  });
});

describe('bounded individual session budgets',()=>{
  it('isolates excessive requests from one buyer without exhausting another buyer budget',async()=>{
    let time=1000;
    const {post,issue}=await setup(false,{perSessionLimit:2,sessionLimit:8,clock:()=>time});
    const a=await issue('buyer-a');
    const b=await issue('buyer-b');
    const activate=async(code:string)=>{
      const res=await post('/api/activate',{code});
      expect(res.status).toBe(200);
      return {Cookie:res.headers.get('set-cookie')!.split(';')[0]};
    };
    const ha=await activate(a.activationCode);
    const hb=await activate(b.activationCode);
    for(let i=0;i<2;i++) expect((await post('/api/session',{},ha)).status).toBe(200);
    for(let i=0;i<10;i++) {
      const res=await post('/api/session',{},ha);
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBe('60');
    }
    expect((await post('/api/session',{},hb)).status).toBe(200);
    time+=60000;
    expect((await post('/api/session',{},ha)).status).toBe(200);
  });
  it('does not consume the shared budget for missing or malformed credentials',async()=>{
    const {post,issue}=await setup(false,{sessionLimit:1});
    for(let i=0;i<5;i++) expect((await post('/api/session',{}, {Cookie:'labbb_session_dev=invalid'})).status).toBe(401);
    const p=await issue();
    const res=await post('/api/activate',{code:p.activationCode});
    const headers={Cookie:res.headers.get('set-cookie')!.split(';')[0]};
    expect((await post('/api/session',{},headers)).status).toBe(200);
    expect((await post('/api/session',{},headers)).status).toBe(429);
  });
  it('bounds the per-session bucket map and frees expired entries',async()=>{
    let time=1000;
    const {post,issue}=await setup(false,{maxSessionBuckets:1,sessionLimit:8,clock:()=>time});
    const a=await issue('bucket-a');
    const b=await issue('bucket-b');
    const ra=await post('/api/activate',{code:a.activationCode});
    const rb=await post('/api/activate',{code:b.activationCode});
    const ha={Cookie:ra.headers.get('set-cookie')!.split(';')[0]};
    const hb={Cookie:rb.headers.get('set-cookie')!.split(';')[0]};
    expect((await post('/api/session',{},ha)).status).toBe(200);
    expect((await post('/api/session',{},hb)).status).toBe(429);
    time+=60000;
    expect((await post('/api/session',{},hb)).status).toBe(200);
  });
});

it('rejects random well-formed tokens without consuming authenticated buyer budgets',async()=>{
  const {post,issue}=await setup(false,{maxSessionBuckets:1,sessionLimit:1});
  for(let i=0;i<10;i++){
    const fake=randomBytes(32).toString('base64url');
    expect((await post('/api/session',{}, {Cookie:'labbb_session_dev='+fake})).status).toBe(401);
  }
  const p=await issue();
  const response=await post('/api/activate',{code:p.activationCode});
  const headers={Cookie:response.headers.get('set-cookie')!.split(';')[0]};
  expect((await post('/api/session',{},headers)).status).toBe(200);
});

describe('commercial purchase reference idempotence',()=>{
  it('rejects concurrent duplicate registrations with an explicit conflict and preserves the original license',async()=>{
    const {post,admin}=await setup();
    const responses=await Promise.all([1,2].map(()=>post('/api/admin/issue',{paymentReference:'same-payment'},admin)));
    expect(responses.map(r=>r.status).sort()).toEqual([201,409]);
    const issued=await responses.find(r=>r.status===201)!.json();
    const conflict=await responses.find(r=>r.status===409)!.json();
    expect(conflict.error).toContain('ya tiene una licencia');
    expect(conflict.activationCode).toBeUndefined();
    const list=await (await post('/api/admin/list',{},admin)).json();
    expect(list.licenses).toHaveLength(1);
    expect(list.licenses[0].id).toBe(issued.id);
    expect((await post('/api/activate',{code:issued.activationCode})).status).toBe(200);
  });
});
