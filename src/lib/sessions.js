import { saveAudio, deleteAudio } from './store.js';
import { sessionScores } from './scoring.js';
import { analyzeSession } from './report/analyze.js';

const LS_SESSIONS = 'mb.sessions';
export const LS_PROFILE = 'mb.profile';

export function loadSessions() { try { return JSON.parse(localStorage.getItem(LS_SESSIONS) || '[]'); } catch { return []; } }
export function storeSessions(list) { try { localStorage.setItem(LS_SESSIONS, JSON.stringify(list.slice(0, 40))); } catch {} }
export function loadProfile() { try { return JSON.parse(localStorage.getItem(LS_PROFILE) || 'null'); } catch { return null; } }
export function storeProfile(p) { try { localStorage.setItem(LS_PROFILE, JSON.stringify(p)); } catch {} }

// owner: the signed-in account's id (null when no accounts or not signed in). Only the owner's
// interviews are uploaded to their account and listed for them on a shared device.
export async function sessionFromEngine(engine, owner = null) {
  const audio = {};
  for (let i = 0; i < engine.turns.length; i++) {
    const t = engine.turns[i];
    if (t._audio) {
      audio[i] = URL.createObjectURL(t._audio);
      try { await saveAudio(`${engine.id}:${i}`, t._audio); } catch { /* storage unavailable — keep for this view only */ }
    }
    delete t._audio;
  }
  const s = {
    id: engine.id, startedAt: engine.startedAt, endedAt: Date.now(), profile: engine.p,
    usedAI: engine.useAI, turns: engine.turns,
    result: sessionScores(engine.turns, engine.p.lang === 'en' ? 'en' : 'hi'), ai: null,
    owner, rev: 0, dirty: true,
  };
  const a = analyzeSession(s, []);
  s.report = { overall: a.overall, marks: a.marks.value, max: a.maxMarks }; // small summary for trends & lists
  storeSessions([s, ...loadSessions().filter((x) => x.id !== s.id)]);
  return { session: s, audio };
}

// Saves a change made on this device (e.g. AI feedback) and marks it for upload. Sync details
// (cloud id, uploaded recordings) are kept from the stored copy, which may be newer than `s`.
export function updateSession(s) {
  const list = loadSessions();
  const cur = list.find((x) => x.id === s.id);
  if (!cur) return s;
  const next = {
    ...s, owner: s.owner ?? cur.owner ?? null, remoteId: s.remoteId || cur.remoteId, rev: (cur.rev || 0) + 1, dirty: true,
    turns: s.turns.map((t, i) => (t.audioPath || !cur.turns[i]?.audioPath ? t : { ...t, audioPath: cur.turns[i].audioPath })),
  };
  storeSessions(list.map((x) => (x.id === s.id ? next : x)));
  try { dispatchEvent(new CustomEvent('mb:session-changed', { detail: next })); } catch {}
  return next;
}

// Records a finished upload. If the session changed again meanwhile (rev moved on), it stays pending.
export function markSynced(id, rev, remoteId, audioPaths = []) {
  const list = loadSessions();
  const cur = list.find((x) => x.id === id);
  if (!cur) return null; // deleted on this device during the upload
  const next = {
    ...cur, remoteId, syncedAt: Date.now(), dirty: (cur.rev || 0) !== rev,
    turns: cur.turns.map((t, i) => (audioPaths[i] && !t.audioPath ? { ...t, audioPath: audioPaths[i] } : t)),
  };
  storeSessions(list.map((x) => (x.id === id ? next : x)));
  return next;
}

export function deleteSession(s) {
  s.turns.forEach((_, i) => deleteAudio(`${s.id}:${i}`).catch(() => {}));
  storeSessions(loadSessions().filter((x) => x.id !== s.id));
}

export function transcriptText(s) {
  return [
    `Mock Board — ${s.profile.exam} interview`, `Candidate: ${s.profile.name}`, `Date: ${new Date(s.startedAt).toLocaleString()}`, '',
    ...s.turns.flatMap((t, i) => [`Q${i + 1} [${t.member}]: ${t.question}`, `A: ${t.answer || '(no answer)'}`, `   (${t.metrics.seconds}s, ${t.metrics.words} words)`, '']),
    'Delivery feedback:', ...s.result.tips.map((t) => '- ' + t),
  ].join('\n');
}
