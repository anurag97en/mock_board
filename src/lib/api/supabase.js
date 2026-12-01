// Real backend: Supabase auth + Postgres (row-level security) + Storage.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { deleteAccount } from '../remote.js';

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const PROFILE_MAP = { name: 'full_name', optional: 'optional_subject' };
const toRow = (p) => {
  const out = {};
  for (const k of ['name', 'exam', 'lang', 'state', 'district', 'graduation', 'optional', 'work', 'hobby', 'service', 'notes']) {
    if (p[k] !== undefined) out[PROFILE_MAP[k] || k] = p[k];
  }
  if (p.consent) out.consent_at = new Date().toISOString();
  return out;
};
const fromRow = (r) => r && ({
  id: r.id, email: r.email, role: r.role, name: r.full_name, exam: r.exam, lang: r.lang, state: r.state,
  district: r.district, graduation: r.graduation, optional: r.optional_subject, work: r.work, hobby: r.hobby,
  service: r.service, notes: r.notes, consentAt: r.consent_at, createdAt: r.created_at,
});

const sessionFromRow = (s) => ({
  remoteId: s.id, clientId: s.client_id, userId: s.user_id,
  candidate: s.candidate ? { name: s.candidate.full_name, email: s.candidate.email } : null,
  mentor: s.mentor ? { name: s.mentor.full_name, email: s.mentor.email } : null,
  startedAt: Date.parse(s.started_at), endedAt: Date.parse(s.ended_at), exam: s.exam, lang: s.lang,
  usedAI: s.used_ai, profile: s.profile_snapshot, result: s.result, ai: s.ai_feedback,
  status: s.status, mentorId: s.mentor_id, turnCount: Array.isArray(s.turns) ? s.turns[0]?.count ?? null : null,
  reviewDone: Array.isArray(s.reviews) ? s.reviews.some((r) => r.completed) : !!s.reviews?.completed,
});

const LIST_COLS = 'id, client_id, user_id, started_at, ended_at, exam, lang, used_ai, profile_snapshot, result, ai_feedback, status, mentor_id, reviews(completed), turns(count)';
const WITH_PEOPLE = `${LIST_COLS}, candidate:profiles!sessions_user_id_fkey(full_name, email), mentor:profiles!sessions_mentor_id_fkey(full_name, email)`;

async function must(q) { const { data, error } = await q; if (error) throw new Error(error.message); return data; }
// Supabase returns at most 1000 rows per request, so long lists are read page by page.
async function all(page) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = await must(page(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export const api = {
  mode: 'supabase',
  async init(onChange) {
    const { data } = await sb.auth.getSession();
    // Supabase advises against awaiting its own calls inside this callback, so the work is deferred.
    sb.auth.onAuthStateChange((event, session) => setTimeout(() => onChange(session?.user || null, event), 0));
    return data.session?.user || null;
  },
  async getToken() { const { data } = await sb.auth.getSession(); return data.session?.access_token || null; },

  async signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; },
  // consentAt: when the person ticked the consent box on the sign-up form (copied to profiles.consent_at).
  async signUp(email, password, name, consentAt) {
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: name, consent_at: consentAt || '' }, emailRedirectTo: location.origin } });
    if (error) throw error;
    return { needsConfirm: !data.session };
  },
  async signInGoogle() { const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }); if (error) throw error; },
  async resetPassword(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin }); if (error) throw error; },
  async updatePassword(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw error; },
  async signOut() { await sb.auth.signOut(); },

  async getProfile() {
    const { data: u } = await sb.auth.getUser();
    if (!u.user) return null;
    return fromRow(await must(sb.from('profiles').select('*').eq('id', u.user.id).single()));
  },
  async saveProfile(p) {
    const { data: u } = await sb.auth.getUser();
    return fromRow(await must(sb.from('profiles').update(toRow(p)).eq('id', u.user.id).select().single()));
  },

  async loadQuestions() { return must(sb.from('questions').select('id, cat, en, hi, needs').eq('active', true)); },
  async adminQuestions() { return must(sb.from('questions').select('*').order('cat').order('id')); },
  async upsertQuestion(q) {
    return must(sb.from('questions').upsert({ id: q.id, cat: q.cat, en: q.en, hi: q.hi, needs: q.needs || [], active: q.active !== false, updated_at: new Date().toISOString() }).select().single());
  },

  // Upload one finished interview (idempotent: safe to retry after a dropped connection).
  async uploadSession(s, getBlob) {
    const { data: u } = await sb.auth.getUser();
    const uid = u.user.id;
    const row = await must(sb.from('sessions').upsert({
      client_id: s.id, user_id: uid, started_at: new Date(s.startedAt).toISOString(), ended_at: new Date(s.endedAt).toISOString(),
      exam: s.profile.exam, lang: s.profile.lang, used_ai: !!s.usedAI, profile_snapshot: s.profile,
      result: s.report ? { ...s.result, summary: s.report } : s.result, // summary: overall /10 and marks, for lists
      ai_feedback: s.ai || null,
    }, { onConflict: 'user_id,client_id' }).select('id').single());
    const turns = [];
    for (const [i, t] of s.turns.entries()) {
      let audio_path = t.audioPath || null;
      if (t.hasAudio && !audio_path) {
        const blob = await getBlob(i);
        if (blob) {
          const path = `${uid}/${s.id}/${i}.${(blob.type || '').includes('mp4') ? 'm4a' : 'webm'}`;
          // No upsert: a retry after a dropped connection finds the file already there, which is fine.
          const { error } = await sb.storage.from('recordings').upload(path, blob, { upsert: false, contentType: blob.type || 'audio/webm' });
          if (!error || String(error.statusCode) === '409' || /exist|duplicate/i.test(error.message || '')) { audio_path = path; t.audioPath = path; }
        }
      }
      turns.push({
        session_id: row.id, idx: i, member: t.member, member_id: t.memberId || '', question: t.question,
        answer: t.answer || '', browser_answer: t.browserAnswer || '', stt_source: t.sttSource || 'browser',
        skipped: !!t.skipped, via: t.via || 'none', metrics: t.metrics || {}, audio_path,
      });
    }
    await must(sb.from('turns').upsert(turns, { onConflict: 'session_id,idx' }));
    return row.id;
  },

  async listMySessions() {
    const { data: u } = await sb.auth.getUser();
    return (await must(sb.from('sessions').select(LIST_COLS).eq('user_id', u.user.id).order('started_at', { ascending: false }).limit(100))).map(sessionFromRow);
  },

  async getSession(remoteId) {
    const s = await must(sb.from('sessions').select(`${WITH_PEOPLE}, turn_rows:turns(*), review:reviews(*)`).eq('id', remoteId).single());
    const out = sessionFromRow(s);
    const turns = [...(s.turn_rows || [])].sort((a, b) => a.idx - b.idx);
    out.turns = await Promise.all(turns.map(async (t) => {
      let audioUrl = null;
      if (t.audio_path) {
        const { data } = await sb.storage.from('recordings').createSignedUrl(t.audio_path, 3600);
        audioUrl = data?.signedUrl || null;
      }
      return {
        memberId: t.member_id, member: t.member, question: t.question, answer: t.answer, browserAnswer: t.browser_answer,
        sttSource: t.stt_source, skipped: t.skipped, via: t.via, metrics: t.metrics, audioPath: t.audio_path, audioUrl,
      };
    }));
    const r = Array.isArray(s.review) ? s.review[0] : s.review;
    out.review = r ? { rubric: r.rubric, perQuestion: r.per_question, summary: r.summary, indicativeMarks: r.indicative_marks, completed: r.completed, mentorId: r.mentor_id, updatedAt: r.updated_at } : null;
    return out;
  },

  async updateAiFeedback(remoteId, ai) { await must(sb.from('sessions').update({ ai_feedback: ai }).eq('id', remoteId)); },

  // Removes one interview and its recordings (the owner, or an admin).
  async deleteSession(remoteId) {
    const turns = await must(sb.from('turns').select('audio_path').eq('session_id', remoteId));
    const paths = turns.map((t) => t.audio_path).filter(Boolean);
    if (paths.length) await sb.storage.from('recordings').remove(paths);
    await must(sb.from('sessions').delete().eq('id', remoteId));
  },

  // ---- mentor
  async mentorQueue() {
    const { data: u } = await sb.auth.getUser();
    const open = await must(sb.from('sessions').select(WITH_PEOPLE).eq('status', 'submitted').is('mentor_id', null).order('started_at').limit(100));
    const mine = await must(sb.from('sessions').select(WITH_PEOPLE).eq('mentor_id', u.user.id).order('started_at', { ascending: false }).limit(100));
    return { open: open.map(sessionFromRow), mine: mine.map(sessionFromRow) };
  },
  async claim(remoteId) {
    const { data: u } = await sb.auth.getUser();
    const rows = await must(sb.from('sessions').update({ mentor_id: u.user.id, status: 'in_review' }).eq('id', remoteId).is('mentor_id', null).select('id'));
    if (!rows.length) throw new Error('Another mentor already took this interview.');
  },
  async saveReview(remoteId, r, completed) {
    const { data: u } = await sb.auth.getUser();
    await must(sb.from('reviews').upsert({
      session_id: remoteId, mentor_id: u.user.id, rubric: r.rubric, per_question: r.perQuestion, summary: r.summary,
      indicative_marks: r.indicativeMarks ?? null, completed: !!completed, updated_at: new Date().toISOString(),
    }));
    if (completed) await must(sb.from('sessions').update({ status: 'reviewed' }).eq('id', remoteId));
  },

  // ---- admin
  async adminStats() { return must(sb.rpc('admin_stats')); },
  async listUsers() { return (await all((from, to) => sb.from('profiles').select('*').order('created_at', { ascending: false }).range(from, to))).map(fromRow); },
  async setRole(uid, role) { await must(sb.from('profiles').update({ role }).eq('id', uid)); },
  async listAllSessions() { return (await all((from, to) => sb.from('sessions').select(WITH_PEOPLE).order('started_at', { ascending: false }).range(from, to))).map(sessionFromRow); },
  // Every answer from every interview, with who gave it (for the CSV download).
  async exportAnswers() {
    const rows = await all((from, to) => sb.from('turns')
      .select('idx, member, question, answer, stt_source, skipped, metrics, audio_path, session:sessions!inner(id, started_at, exam, lang, profile_snapshot, candidate:profiles!sessions_user_id_fkey(full_name, email))')
      .order('session_id').order('idx').range(from, to));
    return rows.map((t) => ({
      sessionId: t.session.id, date: t.session.started_at, exam: t.session.exam, lang: t.session.lang,
      room: t.session.profile_snapshot?.room || '', name: t.session.candidate?.full_name || t.session.profile_snapshot?.name || '',
      email: t.session.candidate?.email || '', n: t.idx + 1, member: t.member, question: t.question, answer: t.answer,
      skipped: t.skipped, seconds: t.metrics?.seconds ?? '', words: t.metrics?.words ?? '', transcribedBy: t.stt_source, hasRecording: !!t.audio_path,
    }));
  },
  async assignMentor(remoteId, mentorId) {
    await must(sb.from('sessions').update({ mentor_id: mentorId || null, status: mentorId ? 'in_review' : 'submitted' }).eq('id', remoteId));
  },

  async deleteMyData() { await deleteAccount(); await sb.auth.signOut(); },
};
