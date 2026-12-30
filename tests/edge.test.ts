// Run: npx --yes tsx --test tests/edge.test.ts
// Uses only mocked server environment and fetch responses; no live credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
let handler: (req: Request) => Promise<Response>;
let calls: string[]=[];
let databaseRows: unknown[]=[];
const env: Record<string,string>={SUPABASE_URL:'https://mock.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'mock-server-secret',ALLOWED_ORIGINS:'https://akuncadangans1tu-beep.github.io'};
(globalThis as any).Deno={env:{get:(name:string)=>env[name]},serve:(fn:any)=>{handler=fn;}};
const realFetch=globalThis.fetch;
globalThis.fetch=(async(input:any, options:any)=>{
  const url=String(input);calls.push(url);
  assert.equal(options.headers.Authorization,'Bearer mock-server-secret');
  if(url.includes('/rest/v1/dubs?')){
    assert.ok(url.includes('published=eq.true'));return new Response(JSON.stringify(databaseRows),{status:200});
  }
  if(url.includes('/storage/v1/object/sign/')){
    assert.equal(JSON.parse(options.body).expiresIn,3600);
    return new Response(JSON.stringify({signedURL:'/object/sign/dub-audio/private.opus?token=mock-signed-token'}),{status:200});
  }
  throw new Error('Unexpected fetch '+url);
}) as typeof fetch;
await import('../supabase/functions/audio-link/index.ts');
const id='11111111-1111-4111-8111-111111111111';
const path=id+'/22222222-2222-4222-8222-222222222222.opus';
const origin='https://akuncadangans1tu-beep.github.io';
const req=(body:unknown, headers:Record<string,string>={})=>new Request('https://mock.supabase.co/functions/v1/audio-link',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});

test('reject an unpublished/missing recording without signing any object',async()=>{
 calls=[];databaseRows=[];const r=await handler(req({id}));assert.equal(r.status,404);assert.equal(calls.length,1);
});
test('published private audio signs only its database path',async()=>{
 calls=[];databaseRows=[{asset_path:path,legacy_url:null}];
 const r=await handler(req({id,path:'../../another-bucket/secret',expiresIn:999999}));
 assert.equal(r.status,200);const d=await r.json();assert.equal(d.expiresIn,3600);
 assert.ok(d.url.startsWith('https://mock.supabase.co/storage/v1/object/sign/'));
 assert.ok(calls[1].endsWith('/dub-audio/'+path));assert.ok(!JSON.stringify(d).includes('mock-server-secret'));
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);
});
test('published legacy HTTPS recording does not call storage',async()=>{
 calls=[];databaseRows=[{asset_path:null,legacy_url:'https://example.com/clip.opus'}];
 const r=await handler(req({id}));assert.equal(r.status,200);assert.equal((await r.json()).url,'https://example.com/clip.opus');assert.equal(calls.length,1);
});
test('reject malicious ID before database access',async()=>{
 calls=[];const r=await handler(req({id:'x&published=eq.false'}));assert.equal(r.status,400);assert.equal(calls.length,0);
});
test('reject unsupported origin and method',async()=>{
 assert.equal((await handler(req({id},{Origin:'https://evil.invalid'}))).status,403);
 assert.equal((await handler(new Request('https://mock.supabase.co/functions/v1/audio-link'))).status,405);
});
test('bound request size',async()=>{
 const r=await handler(req({id,unused:'x'.repeat(1500)}));assert.equal(r.status,413);
});
test('reject stored path traversal',async()=>{
 calls=[];databaseRows=[{asset_path:'../private-secret',legacy_url:null}];const r=await handler(req({id}));assert.equal(r.status,502);assert.equal(calls.length,1);
});
test('finish mocked tests',()=>{globalThis.fetch=realFetch;});
