// Public playback broker. Deploy with JWT verification disabled for this function ONLY.
// Authorization for playback is the published flag, checked with the server-side key.
// Never expose SUPABASE_SERVICE_ROLE_KEY in the website or returned JSON.
const project = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') || 'https://akuncadangans1tu-beep.github.io').split(',').map(s=>s.trim()).filter(Boolean);
Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  const cors: Record<string,string> = {
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Vary':'Origin',
    'Cache-Control':'no-store',
  };
  if (origin && allowedOrigins.includes(origin)) cors['Access-Control-Allow-Origin']=origin;
  const reply=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{...cors,'Content-Type':'application/json'}});
  if (origin && !allowedOrigins.includes(origin)) return reply(403,{error:'Origin not allowed.'});
  if (req.method==='OPTIONS') return new Response(null,{status:204,headers:cors});
  if (req.method!=='POST') return reply(405,{error:'Use POST.'});
  if (!project || !serviceKey) return reply(503,{error:'Playback service is not configured.'});
  try {
    // Bound the body even when Content-Length is absent or misleading.
    if (Number(req.headers.get('content-length') || 0)>1024) return reply(413,{error:'Request too large.'});
    const reader=req.body?.getReader();if(!reader)return reply(400,{error:'Missing request body.'});
    const chunks:Uint8Array[]=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024){await reader.cancel();return reply(413,{error:'Request too large.'});}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
    const input=JSON.parse(new TextDecoder().decode(bytes));
    if (typeof input.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) return reply(400,{error:'Invalid recording ID.'});
    const headers={apikey:serviceKey,Authorization:`Bearer ${serviceKey}`};
    const res=await fetch(`${project}/rest/v1/dubs?id=eq.${encodeURIComponent(input.id)}&published=eq.true&select=asset_path,legacy_url&limit=1`,{headers});
    if(!res.ok) return reply(502,{error:'Catalog is unavailable.'});
    const rows=await res.json();const row=rows[0];
    if(!row)return reply(404,{error:'Recording is not published or does not exist.'});
    if(row.legacy_url){
      const u=new URL(row.legacy_url);
      if(u.protocol!=='https:'||u.username||u.password)return reply(502,{error:'Invalid audio URL.'});
      return reply(200,{url:u.href,expiresIn:null});
    }
    if(typeof row.asset_path!=='string'||! /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(opus|mp3|ogg|wav|m4a|flac)$/.test(row.asset_path))return reply(502,{error:'Invalid stored audio path.'});
    // The request cannot choose the storage path, bucket, or expiration.
    const path=row.asset_path.split('/').map(encodeURIComponent).join('/');
    const signed=await fetch(`${project}/storage/v1/object/sign/dub-audio/${path}`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600})});
    if(!signed.ok)return reply(502,{error:'Could not prepare playback.'});
    const data=await signed.json();const relative=data.signedURL||data.signedUrl;
    if(typeof relative!=='string')return reply(502,{error:'No playback URL returned.'});
    const url=relative.startsWith('https://')?relative:project+(relative.startsWith('/storage/v1/')?'':'/storage/v1')+(relative.startsWith('/')?relative:'/'+relative);
    return reply(200,{url,expiresIn:3600});
  } catch {
    return reply(400,{error:'Unable to process playback request.'});
  }
});
