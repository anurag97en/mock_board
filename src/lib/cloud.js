// Accounts and the cloud copy of interviews (Supabase). Turned on by VITE_SUPABASE_URL and
// VITE_SUPABASE_ANON_KEY; without them the app keeps everything in this browser, as before.
// Interviews are always saved on the device first, then uploaded when the person is signed in
// and online, so nothing is lost if the connection drops.
import { DEMO } from './config.js';
import { setTokenGetter } from './remote.js';
import { getAudio } from './store.js';
import { loadSessions, markSynced } from './sessions.js';

export const cloudOn = !DEMO;

let apiP = null;
// The Supabase client is loaded only when accounts are configured, so the offline app stays small.
export function cloudApi() {
  if (!cloudOn) return Promise.reject(new Error('Accounts are not set up on this site.'));
  return (apiP ||= import('./api/supabase.js').then((m) => { setTokenGetter(() => m.api.getToken()); return m.api; }));
}

// The signed-in person's profile, kept so the app knows their role and consent while offline.
const LS_ME = 'mb.me';
export const cachedMe = () => { try { return JSON.parse(localStorage.getItem(LS_ME) || 'null'); } catch { return null; } };
export const cacheMe = (me) => { try { if (me) localStorage.setItem(LS_ME, JSON.stringify(me)); else localStorage.removeItem(LS_ME); } catch {} };

const inflight = new Map();
// Uploads one interview with its recordings. Safe to call again: the server de-duplicates.
export function uploadSession(s) {
  if (inflight.has(s.id)) return inflight.get(s.id);
  const run = (async () => {
    const api = await cloudApi();
    const copy = JSON.parse(JSON.stringify(s));
    const remoteId = await api.uploadSession(copy, (i) => getAudio(`${s.id}:${i}`).catch(() => null));
    return markSynced(s.id, copy.rev || 0, remoteId, copy.turns.map((t) => t.audioPath || null));
  })().finally(() => inflight.delete(s.id));
  inflight.set(s.id, run);
  return run;
}

// Interviews deleted while offline are remembered and removed from the account later.
const LS_TOMBS = 'mb.deletedRemote';
const tombs = () => { try { return JSON.parse(localStorage.getItem(LS_TOMBS) || '[]'); } catch { return []; } };
const setTombs = (t) => { try { localStorage.setItem(LS_TOMBS, JSON.stringify(t)); } catch {} };

export async function deleteRemote(remoteId) {
  if (!remoteId) return;
  try { await (await cloudApi()).deleteSession(remoteId); }
  catch { setTombs([...new Set([...tombs(), remoteId])]); }
}

let syncing = null;
// Sends everything this person did on this device that isn't in their account yet.
export function syncPending(userId) {
  if (!cloudOn || !userId || !navigator.onLine) return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    const api = await cloudApi();
    for (const id of tombs()) {
      try { await api.deleteSession(id); setTombs(tombs().filter((x) => x !== id)); } catch { /* try again next time */ }
    }
    for (const s of loadSessions()) {
      if (s.owner !== userId || (s.remoteId && !s.dirty)) continue;
      try { await uploadSession(s); } catch { /* stays pending; retried when back online */ }
    }
  })().finally(() => { syncing = null; });
  return syncing;
}

// Status of one local interview's cloud copy, for the Past sessions list.
export function syncState(s) {
  if (!cloudOn || !s.owner) return null;
  if (inflight.has(s.id)) return 'uploading';
  return s.remoteId && !s.dirty ? 'saved' : 'pending';
}
