import { DEFAULT_SONG, validSong, songTitle, populateSongs } from './songs.js';
import { importBestDayEver } from './bulk-import.js';
import { configured, ensureConfig, request, login, logout, checkAdmin, hasSession, signAdminAudio, objectPath, httpsURL, parseVTT } from './api.js';
const $=id=>document.getElementById(id);
let rows=[], current=null, dirty=false, busy=false, previewURL='';
populateSongs($('admin-song-filter'),{all:true});populateSongs($('song_key'));
const editable=['song_key','title','language','version','broadcaster','credits','description','lyrics','subtitles','legacy_url','sort_order'];
function say(message){$('status').textContent=message;}
function mode(signedIn){$('signin').hidden=signedIn;$('workspace').hidden=!signedIn;}
async function task(fn){
  if(busy)return;busy=true;
  const controls=[...document.querySelectorAll('button,input,textarea,select')];
  const prior=controls.map(c=>c.disabled);controls.forEach(c=>c.disabled=true);
  try{await fn();}catch(e){console.error(e);say(e.message||'The operation failed.');if(!hasSession())mode(false);}
  finally{controls.forEach((c,i)=>c.disabled=prior[i]);busy=false;}
}
async function load(){rows=await request('/rest/v1/dubs?select=*&order=sort_order.asc,title.asc',{},true);render();}
function render(){
  const q=$('search').value.trim().toLocaleLowerCase();const list=$('recordings');list.replaceChildren();
  const group=$('admin-song-filter').value;
  const found=rows.filter(r=>(!group||r.song_key===group)&&[songTitle(r.song_key),r.title,r.language,r.version,r.broadcaster].join(' ').toLocaleLowerCase().includes(q));
  $('list-count').textContent=`${found.length} shown / ${rows.length} total; ${rows.filter(r=>r.published).length} published.`;
  for(const r of found){const li=document.createElement('li');const b=document.createElement('button');b.type='button';b.textContent=r.title;b.addEventListener('click',()=>{if(discard())open(r);});li.append(b,document.createTextNode(` ${r.published?'Published':'Draft'} · ${songTitle(r.song_key)} · ${r.language}${r.version?' · '+r.version:''}`));list.append(li);}
}
function discard(){return !dirty||confirm('Discard unsaved changes?');}
function stopPreview(){const a=$('preview-player');a.pause();a.removeAttribute('src');a.load();a.hidden=true;previewURL='';}
function open(r=null){
  stopPreview();current=r?{...r}:null;
  for(const k of editable)$(k).value=r?.[k]??(k==='sort_order'?0:k==='song_key'?($('admin-song-filter').value||DEFAULT_SONG):'');
  $('published').checked=Boolean(r?.published);$('rights').checked=false;
  $('audio-file').value='';$('vtt-file').value='';
  $('editor-title').textContent=r?'Edit recording':'New recording';
  $('record-id').textContent=r?`ID: ${r.id}`:'A new UUID will be assigned when you save.';
  $('audio-current').textContent=r?.asset_path?'Private stored file: '+r.asset_path:r?.legacy_url?'External audio: '+r.legacy_url:'No audio saved yet.';
  $('editor').hidden=false;dirty=false;$('title').focus();
}
$('editor').addEventListener('input',()=>dirty=true);
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
$('search').addEventListener('input',render);
$('admin-song-filter').addEventListener('change',render);
$('new').addEventListener('click',()=>{if(discard())open();});
$('cancel').addEventListener('click',()=>{if(discard()){stopPreview();$('editor').hidden=true;dirty=false;}});
$('reload').addEventListener('click',()=>task(async()=>{await load();say('List refreshed. Unsaved editor content was not changed.');}));
$('login-form').addEventListener('submit',e=>{e.preventDefault();task(async()=>{
  await login($('email').value.trim(),$('password').value);$('password').value='';
  await checkAdmin();mode(true);await load();say('Signed in as an administrator.');
});});
$('logout').addEventListener('click',()=>{if(discard())task(async()=>{await logout();stopPreview();dirty=false;$('editor').hidden=true;rows=[];$('recordings').replaceChildren();mode(false);say('Signed out.');});});
$('vtt-file').addEventListener('change',()=>task(async()=>{
  const f=$('vtt-file').files[0];if(!f)return;if(f.size>800000)throw new Error('Subtitle file is too large.');
  const text=await f.text();if(text.length>200000)throw new Error('Subtitles exceed 200,000 characters.');
  const cues=parseVTT(text);$('subtitles').value=text;dirty=true;say(`Imported ${cues.length} subtitle cues. Review timing before saving.`);
}));
$('check-vtt').addEventListener('click',()=>task(async()=>{say(`Valid timing syntax: ${parseVTT($('subtitles').value).length} cues. Accuracy and synchronization still need review.`);}));
const mime={opus:'audio/ogg',ogg:'audio/ogg',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',flac:'audio/flac'};
async function removeObject(path){return request('/storage/v1/object/dub-audio',{method:'DELETE',body:{prefixes:[path]}},true);}
function payload(){
  const p={};for(const k of editable)p[k]=$(k).value;
  for(const k of ['title','language','version','broadcaster','credits','description'])p[k]=p[k].trim();
  if(!p.title||!p.language)throw new Error('A title and language are required.');
  if(!validSong(p.song_key))throw new Error('Choose a valid song. Install migration 002 before saving.');
  p.sort_order=Number(p.sort_order);if(!Number.isInteger(p.sort_order)||p.sort_order< -2147483648||p.sort_order>2147483647)throw new Error('Sort order must be a 32-bit integer.');
  parseVTT(p.subtitles);
  p.published=$('published').checked;
  if(!$('rights').checked)throw new Error('Review the permission confirmation before saving.');
  return p;
}
$('editor').addEventListener('submit',e=>{e.preventDefault();task(async()=>{
  const p=payload(),f=$('audio-file').files[0];const id=current?.id||crypto.randomUUID();let uploaded=null,committed=false;
  const oldPath=current?.asset_path;
  try{
    if(f){
      const ext=f.name.split('.').at(-1).toLowerCase();if(!mime[ext])throw new Error('Supported audio: Opus, MP3, Ogg, WAV, M4A, FLAC.');
      if(!f.size||f.size>25000000)throw new Error('Audio must be nonempty and no larger than 25 MB.');
      uploaded=`${id}/${crypto.randomUUID()}.${ext}`;say('Uploading audio. Keep this tab open…');
      await request('/storage/v1/object/dub-audio/'+objectPath(uploaded),{method:'POST',body:f,binary:true,headers:{'Content-Type':mime[ext],'x-upsert':'false'}},true);
      p.asset_path=uploaded;p.legacy_url=null;
    }else if(p.legacy_url.trim()){
      p.legacy_url=httpsURL(p.legacy_url.trim());if(!p.legacy_url)throw new Error('External audio must be an HTTPS URL without embedded credentials.');p.asset_path=null;
    }else if(current?.asset_path){p.asset_path=current.asset_path;p.legacy_url=null;}
    else throw new Error('Upload an audio file or supply an HTTPS audio URL.');
    let saved;
    if(current){
      saved=await request(`/rest/v1/dubs?id=eq.${id}&updated_at=eq.${encodeURIComponent(current.updated_at)}`,{method:'PATCH',body:p,headers:{Prefer:'return=representation'}},true);
      if(!saved?.length)throw new Error('This record changed in another tab. Refresh the list and reopen it before saving.');
    }else saved=await request('/rest/v1/dubs',{method:'POST',body:{id,...p},headers:{Prefer:'return=representation'}},true);
    committed=true;dirty=false;let warning='';
    if(oldPath&&oldPath!==p.asset_path){try{await removeObject(oldPath);}catch{warning=' The old private object could not be removed; clean it up in Supabase Storage.';}}
    await load();open(saved[0]);say(`Saved as ${p.published?'published':'draft'}.${warning}`);
  }catch(e){
    if(uploaded&&!committed){try{await removeObject(uploaded);}catch{e.message+=' An unreferenced upload may remain in Storage; remove it manually.';}}
    throw e;
  }
});});
$('preview').addEventListener('click',()=>task(async()=>{
  if(!current)throw new Error('Save the recording first.');
  previewURL=current.asset_path?await signAdminAudio(current.asset_path):httpsURL(current.legacy_url);
  if(!previewURL)throw new Error('No playable saved source.');const a=$('preview-player');a.src=previewURL;a.hidden=false;await a.play();say('Previewing the saved recording, not any unsaved replacement.');
}));
$('unpublish').addEventListener('click',()=>{if(!current)return say('No saved recording is selected.');if(dirty&&!confirm('Unpublish the saved record and discard unsaved edits?'))return;task(async()=>{
  const result=await request(`/rest/v1/dubs?id=eq.${current.id}&updated_at=eq.${encodeURIComponent(current.updated_at)}`,{method:'PATCH',body:{published:false},headers:{Prefer:'return=representation'}},true);
  if(!result?.length)throw new Error('Record changed; refresh and reopen it.');await load();open(result[0]);say('Unpublished. Previously issued private playback links can remain usable for up to one hour. External/GitHub files are not removed.');
});});
$('delete').addEventListener('click',()=>{
  if(!current)return say('No saved recording is selected.');
  if(prompt(`Permanently delete “${current.title}”? Type DELETE. Audio in private storage will also be removed; external audio will not.`)!=='DELETE')return;
  task(async()=>{
    const r=current;
    const deleted=await request(`/rest/v1/dubs?id=eq.${r.id}&updated_at=eq.${encodeURIComponent(r.updated_at)}`,{method:'DELETE',headers:{Prefer:'return=representation'}},true);
    if(!deleted?.length)throw new Error('Record changed; refresh and reopen it.');
    let warning='';if(r.asset_path){try{await removeObject(r.asset_path);}catch{warning=' Its storage object still needs manual removal in Supabase.';}}
    dirty=false;current=null;stopPreview();$('editor').hidden=true;await load();say('Recording deleted.'+warning);
  });
});
$('import').addEventListener('click',()=>{
  if(!confirm('Import the 35 source entries as published records with existing public GitHub audio links? Existing IDs will be skipped; audio files are not uploaded or checked.'))return;
  task(async()=>{
    const res=await fetch('import-existing.json',{cache:'no-store'});if(!res.ok)throw new Error('Missing import-existing.json.');const data=await res.json();
    await load();const existing=new Set(rows.map(r=>r.id));const fresh=data.filter(r=>!existing.has(r.id));
    if(fresh.length)await request('/rest/v1/dubs?on_conflict=id',{method:'POST',body:fresh,headers:{Prefer:'resolution=ignore-duplicates,return=minimal'}},true);
    await load();say(`Migration completed: ${fresh.length} entries proposed for import. Existing IDs were left unchanged. Check that the linked files exist on GitHub.`);
  });
});
$('export').addEventListener('click',()=>task(async()=>{
  await load();const blob=new Blob([JSON.stringify(rows,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='song-catalog-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Metadata backup downloaded. Audio files are not included.');
}));
$('bulk-import').addEventListener('click',()=>{
  if(!discard())return;
  const files=[...$('bulk-files').files];
  if(!$('bulk-rights').checked)return say('Confirm upload permission and review responsibility first.');
  if(!files.length)return say('Select the extracted Best Day Ever .opus files first.');
  if(!confirm('Upload matching Best Day Ever files to private storage and create drafts only? Existing IDs will not be changed.'))return;
  task(async()=>{
    dirty=false;stopPreview();$('editor').hidden=true;
    const summary=await importBestDayEver(files,say);
    await load();$('admin-song-filter').value='best-day-ever';render();
    say(`Import finished: ${summary.created} new drafts; ${summary.skipped} existing entries skipped. Review each recording and publish deliberately.`);
  });
});
(async()=>{try{ensureConfig();if(hasSession()){await checkAdmin();mode(true);await load();say('Administrator session restored.');}else say('Sign in with your pre-created administrator account.');}catch(e){mode(false);say(e.message);}})();
