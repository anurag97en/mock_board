// Calls to our own Netlify functions, with the user's login token attached.
import { API_BASE } from './config.js';

let tokenGetter = async () => null;
export const setTokenGetter = (fn) => { tokenGetter = fn; };

async function headers(extra = {}) {
  const t = await tokenGetter();
  return t ? { ...extra, Authorization: `Bearer ${t}` } : extra;
}

async function request(path, init = {}, timeoutMs = 25000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(API_BASE + path, { ...init, signal: ctl.signal, cache: 'no-store' });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error || 'HTTP ' + r.status), { status: r.status });
    return body;
  } finally { clearTimeout(timer); }
}

let caps = null;
// What the server offers: { configured (AI), provider, stt, accounts }
export async function serverCaps(force = false) {
  if (!navigator.onLine) return { configured: false, stt: false };
  if (caps && !force) return caps;
  try { caps = await request('/interviewer', { method: 'GET' }, 5000); }
  catch { caps = { configured: false, stt: false }; }
  return caps;
}

export async function aiNext(body) {
  return request('/interviewer', { method: 'POST', headers: await headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ mode: 'next', ...body }) });
}
export async function aiEvaluate(body) {
  return request('/interviewer', { method: 'POST', headers: await headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ mode: 'evaluate', ...body }) }, 60000);
}
export async function transcribeAudio(blob, lang, seconds, prev = '', timeoutMs = 60000) {
  const fd = new FormData();
  fd.append('file', blob, 'answer.' + ((blob.type || '').includes('mp4') ? 'mp4' : 'webm'));
  fd.append('lang', lang);
  fd.append('seconds', String(Math.max(1, Math.round(seconds || 30))));
  if (prev) fd.append('prev', prev);
  return request('/transcribe', { method: 'POST', headers: await headers(), body: fd }, timeoutMs);
}
export async function deleteAccount() {
  return request('/delete-account', { method: 'POST', headers: await headers() });
}
