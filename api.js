import { CONFIG } from './config.js';

export const base = CONFIG.supabaseUrl.replace(/\/$/, '');
export const configured = Boolean(base && CONFIG.publicKey);
let session = null;
let refreshPromise = null;
const storageKey = 'gary-admin-session-v1';
try { session = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch { /* no saved session */ }

export function ensureConfig() {
  if (!configured) throw new Error('Set the public project URL and public key in config.js first.');
  if (!/^https:\/\/[^/]+$/.test(base)) throw new Error('The project URL must be an HTTPS origin, without an API path.');
  if (CONFIG.publicKey.startsWith('sb_secret_')) throw new Error('A secret key must never be used in this website. Use a public publishable/anon key.');
  try {
    const token = CONFIG.publicKey.split('.')[1];
    if (token && JSON.parse(atob(token.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role') {
      throw new Error('Remove this service_role key from config.js and rotate it immediately. Use a public anon key.');
    }
  } catch (e) { if (e.message?.includes('service_role')) throw e; }
}
function remember(s) {
  session = s ? { ...s, expires_at: s.expires_at || Math.floor(Date.now()/1000) + s.expires_in } : null;
  try { if (session) sessionStorage.setItem(storageKey, JSON.stringify(session)); else sessionStorage.removeItem(storageKey); } catch { /* memory-only */ }
}
export function hasSession() { return Boolean(session?.access_token); }
export function clearSession() { remember(null); }
async function errorMessage(response) {
  let d = {}; try { d = await response.json(); } catch { /* not JSON */ }
  return d.msg || d.error_description || d.message || (typeof d.error === 'string' ? d.error : '') || `Request failed (${response.status}).`;
}
async function raw(path, { method = 'GET', body, token, headers = {}, binary = false } = {}) {
  ensureConfig();
  const h = { apikey: CONFIG.publicKey, ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  else if (CONFIG.publicKey.split('.').length === 3) h.Authorization = `Bearer ${CONFIG.publicKey}`;
  if (body !== undefined && !binary) h['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : binary ? body : JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) throw new Error(await errorMessage(res));
  if (res.status === 204) return null;
  const text = await res.text(); return text ? JSON.parse(text) : null;
}
export async function accessToken() {
  if (!session?.access_token) throw new Error('Please sign in again.');
  if ((session.expires_at || 0) <= Date.now()/1000 + 90) {
    if (!refreshPromise) refreshPromise = (async () => {
      try { remember(await raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } })); }
      catch (e) { clearSession(); throw new Error('Session expired. Please sign in again.'); }
      finally { refreshPromise = null; }
    })();
    await refreshPromise;
  }
  return session.access_token;
}
export async function request(path, options = {}, authenticated = false) {
  return raw(path, { ...options, token: authenticated ? await accessToken() : undefined });
}
export async function login(email, password) {
  remember(await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
}
export async function logout() {
  try { if (session) await raw('/auth/v1/logout', { method: 'POST', token: await accessToken() }); }
  finally { clearSession(); }
}
export async function checkAdmin() {
  const result = await request('/rest/v1/rpc/is_admin', { method: 'POST', body: {} }, true);
  if (result !== true) { await logout(); throw new Error('This account is not an administrator.'); }
}
export const objectPath = p => p.split('/').map(encodeURIComponent).join('/');
export async function signAdminAudio(path) {
  const d = await request('/storage/v1/object/sign/dub-audio/' + objectPath(path), { method: 'POST', body: { expiresIn: 3600 } }, true);
  return storageURL(d.signedURL || d.signedUrl);
}
export function storageURL(path) {
  if (!path) throw new Error('Storage did not return a playback URL.');
  if (path.startsWith('https://')) return path;
  return base + (path.startsWith('/storage/v1/') ? '' : '/storage/v1') + (path.startsWith('/') ? path : '/' + path);
}
export function httpsURL(value) {
  if (!value) return '';
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; }
}

export function parseVTT(text) {
  if (!text.trim()) return [];
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!/^WEBVTT(?:[ \t].*)?\n/.test(normalized + '\n')) throw new Error('Subtitles must begin with WEBVTT.');
  const time = s => {
    if (!/^(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}$/.test(s)) return NaN;
    const a = s.split(':').map(Number); if (a.at(-1) >= 60 || a.at(-2) >= 60) return NaN;
    return a.length === 3 ? a[0]*3600+a[1]*60+a[2] : a[0]*60+a[1];
  };
  const cues=[];
  const blocks=normalized.split(/\n[ \t]*\n/);
  const header=blocks.shift();
  if (header.includes('-->')) throw new Error('Leave a blank line between WEBVTT and the first subtitle cue.');
  for (const block of blocks) {
    const lines=block.trim().split('\n');
    if (!block.trim() || /^(NOTE(?:\s|$)|STYLE$|REGION$)/.test(lines[0])) continue;
    const i=lines.findIndex(l=>l.includes('-->'));
    if (i < 0) throw new Error('A subtitle block is missing its timing line.');
    const match=lines[i].match(/^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/);
    if (!match) throw new Error('Invalid subtitle timing.');
    const start=time(match[1]),end=time(match[2]);
    if (!Number.isFinite(start)||!Number.isFinite(end)||end<=start) throw new Error('Subtitle end times must be after valid start times.');
    cues.push({start,end,text:lines.slice(i+1).join('\n').replace(/<[^>]*>/g,'')});
  }
  return cues;
}
