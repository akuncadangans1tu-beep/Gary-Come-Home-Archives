import { configured, ensureConfig, request, httpsURL, parseVTT } from './api.js';
const catalog=document.getElementById('catalog'),status=document.getElementById('catalog-status');
function el(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
const blobs=[];
function render(rows){
  catalog.replaceChildren();
  const languages=new Set(rows.map(r=>r.language));
  document.getElementById('catalog-summary').textContent=`${rows.length} published versions across ${languages.size} language labels.`;
  if(!rows.length){catalog.append(el('p','No recordings have been published yet.'));return;}
  for(const r of rows){
    const section=el('section');const id='dub-'+r.id;section.setAttribute('aria-labelledby',id);
    const h=el('h2',r.title);h.id=id;section.append(h);
    section.append(el('p',[r.language,r.version,r.broadcaster].filter(Boolean).join(' · ')));
    if(r.description)section.append(el('p',r.description));
    if(r.credits)section.append(el('p','Credits: '+r.credits));
    const load=el('button','Load audio');load.type='button';
    const note=el('p','Audio is not requested until you load it.');note.setAttribute('role','status');
    const audio=el('audio');audio.controls=true;audio.preload='none';audio.hidden=true;audio.style.width='100%';audio.setAttribute('aria-label',r.title);
    const subtitle=el('p');subtitle.style.whiteSpace='pre-wrap';subtitle.setAttribute('aria-label','Current subtitle');
    const download=el('a','Open / download audio');download.hidden=true;download.rel='noopener';download.target='_blank';
    let cues=[];
    if(r.subtitles){
      try{cues=parseVTT(r.subtitles);}catch{note.textContent='Subtitles have a formatting problem; audio is still available.';}
      const url=URL.createObjectURL(new Blob([r.subtitles],{type:'text/vtt;charset=utf-8'}));blobs.push(url);
      const a=el('a','Download subtitles (.vtt)');a.href=url;a.download=r.title.replace(/[^\p{L}\p{N}._-]+/gu,'-')+'.vtt';
      const p=el('p');p.append(a);section.append(p);
    }
    audio.addEventListener('timeupdate',()=>{subtitle.textContent=cues.filter(c=>audio.currentTime>=c.start&&audio.currentTime<c.end).map(c=>c.text).join('\n');});
    audio.addEventListener('emptied',()=>subtitle.textContent='');
    audio.addEventListener('error',()=>{note.textContent='Playback failed or the link expired. Try Load audio again, or open the file in an Opus-compatible player.';});
    load.addEventListener('click',async()=>{
      load.disabled=true;note.textContent='Getting playback link…';
      try{
        const d=await request('/functions/v1/audio-link',{method:'POST',body:{id:r.id}});
        const url=httpsURL(d.url);if(!url)throw new Error('No valid playback URL was returned.');
        audio.src=url;audio.hidden=false;download.href=url;download.hidden=false;
        load.textContent='Reload audio link';note.textContent='Ready. Downloaded copies are independent of later catalog changes.';
        try{await audio.play();}catch{note.textContent='Ready. Press play to listen.';}
      }catch(e){note.textContent='Could not load audio: '+e.message;}
      finally{load.disabled=false;}
    });
    section.append(load,audio,subtitle,note,download);
    if(r.lyrics){const details=el('details');details.append(el('summary','Lyrics / transcript'));const text=el('div',r.lyrics);text.style.whiteSpace='pre-wrap';details.append(text);section.append(details);}
    catalog.append(section);
  }
}
window.addEventListener('pagehide',()=>{blobs.forEach(url=>URL.revokeObjectURL(url));});
if(!configured){
  status.textContent='Showing the original static archive. Database-backed updates are not configured yet.';
}else{
  // Never fall back to old static players when the live catalog is configured:
  // doing so could show a recording that an administrator has unpublished.
  catalog.replaceChildren();status.textContent='Loading published recordings…';
  (async()=>{try{
    ensureConfig();
    const rows=await request('/rest/v1/dubs?select=id,title,language,version,broadcaster,credits,description,lyrics,subtitles,sort_order&published=eq.true&order=sort_order.asc,title.asc');
    render(rows);status.textContent='';
  }catch(e){status.textContent='The catalog could not be loaded. Please try again later. '+e.message;}})();
}
