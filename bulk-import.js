import { request, objectPath } from './api.js';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields=['title','language','version','broadcaster','credits','description','lyrics','subtitles','sort_order'];
export async function importBestDayEver(files,say){
  const response=await fetch('import-best-day-ever.json',{cache:'no-store'});
  if(!response.ok)throw new Error('Missing import-best-day-ever.json.');
  const manifest=await response.json();
  if(!Array.isArray(manifest)||manifest.length!==53)throw new Error('Expected the supplied 53-entry import manifest.');
  const ids=new Set(),names=new Set();
  for(const m of manifest){
    if(!UUID.test(m.id)||ids.has(m.id)||!/^\d{2}-[A-Za-z0-9-]+\.opus$/.test(m.filename)||names.has(m.filename)||!/^[0-9a-f]{64}$/.test(m.sha256)||!Number.isInteger(m.bytes)||m.bytes<=0||m.bytes>25000000||m.record?.song_key!=='best-day-ever')throw new Error('Invalid or duplicate import metadata.');
    ids.add(m.id);names.add(m.filename);
  }
  // Explicit column selection also verifies the grouping migration before uploads.
  const existing=await request('/rest/v1/dubs?select=id,song_key,asset_path',{},true);
  const existingById=new Map(existing.map(r=>[r.id,r]));
  for(const m of manifest){if(existingById.has(m.id)&&existingById.get(m.id).song_key!=='best-day-ever')throw new Error('An import ID belongs to another song. Nothing was uploaded.');}
  const byName=new Map();
  for(const f of files){if(byName.has(f.name)||!names.has(f.name))throw new Error('Unexpected or duplicate selected file: '+f.name);byName.set(f.name,f);}
  const pending=manifest.filter(m=>!existingById.has(m.id));
  const missing=pending.filter(m=>!byName.has(m.filename));
  if(missing.length)throw new Error(`Select all remaining files. Missing ${missing.length}, including ${missing.slice(0,3).map(m=>m.filename).join(', ')}. Nothing was uploaded.`);
  // Validate every pending file before the first write. No audio is sent for hashes.
  for(let i=0;i<pending.length;i++){
    const m=pending[i],f=byName.get(m.filename);say(`Checking local file ${i+1}/${pending.length}: ${f.name}`);
    if(f.size!==m.bytes)throw new Error('File size mismatch: '+f.name+'. Nothing was uploaded.');
    const digest=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
    const hash=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
    if(hash!==m.sha256)throw new Error('File content mismatch: '+f.name+'. Nothing was uploaded.');
  }
  let created=0;
  for(const m of pending){
    const f=byName.get(m.filename),path=`${m.id}/${crypto.randomUUID()}.opus`;
    let uploaded=false,attemptedInsert=false;
    try{
      say(`Uploading private draft ${created+1}/${pending.length}: ${f.name}. Keep this tab open.`);
      await request('/storage/v1/object/dub-audio/'+objectPath(path),{method:'POST',body:f,binary:true,headers:{'Content-Type':'audio/ogg','x-upsert':'false'}},true);
      uploaded=true;
      const record={id:m.id,song_key:'best-day-ever',asset_path:path,legacy_url:null,published:false};
      for(const key of fields)record[key]=m.record[key];
      attemptedInsert=true;
      await request('/rest/v1/dubs',{method:'POST',body:record,headers:{Prefer:'return=representation'}},true);
      created++;
    }catch(error){
      // An insert may commit even if its response is lost. Never remove audio
      // until a read-back confirms that this upload is not referenced by its row.
      if(uploaded){
        let safeToRemove=!attemptedInsert;
        if(attemptedInsert){
          try{
            const found=await request(`/rest/v1/dubs?id=eq.${m.id}&select=id,asset_path`,{},true);
            if(found.some(r=>r.asset_path===path)){created++;continue;}
            safeToRemove=true;
          }catch{
            error.message+=` Commit state is unknown; upload retained at ${path}. Refresh the admin list before retrying; do not delete a referenced object.`;
          }
        }
        if(safeToRemove){try{await request('/storage/v1/object/dub-audio',{method:'DELETE',body:{prefixes:[path]}},true);}catch{error.message+=` Unreferenced object may remain at ${path}; inspect Storage manually.`;}}
      }
      error.message=`Import stopped after ${created} new drafts. Already saved entries remain; reselect files to resume. ${error.message}`;
      throw error;
    }
  }
  return {created,skipped:manifest.length-pending.length};
}
