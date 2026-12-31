export const SONGS=Object.freeze([
  Object.freeze({key:'gary-come-home',title:'Gary Come Home'}),
  Object.freeze({key:'best-day-ever',title:'Best Day Ever'})
]);
export const DEFAULT_SONG='gary-come-home';
export const validSong=key=>SONGS.some(s=>s.key===key);
export const songTitle=key=>SONGS.find(s=>s.key===key)?.title||'Unknown song';
export function populateSongs(select,{all=false}={}){
  select.replaceChildren();
  if(all){const o=document.createElement('option');o.value='';o.textContent='All songs';select.append(o);}
  for(const s of SONGS){const o=document.createElement('option');o.value=s.key;o.textContent=s.title;select.append(o);}
}
