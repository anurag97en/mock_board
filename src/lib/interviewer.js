import { serverCaps, aiNext, aiEvaluate as aiEval } from './remote.js';
import { MEMBERS, MEMBER_AREAS, QUESTIONS, OPENING, CLOSING, FOLLOW_UPS } from './questions.js';
import { BPSC70 } from './bpsc70.js';
import { hindiProfile } from './hindiNames.js';

const API = '/api/interviewer';

export function fill(tpl, p) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (p[k] || '').toString().trim() || '');
}

const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

function profileForTemplates(p) {
  const hobby = (p.hobby || '').split(/[,;/]| and /i)[0].trim();
  return { ...p, hobby, service: p.service && p.service !== 'Other' ? p.service : '' };
}

/* ---------------- Offline planner ---------------- */
// Builds an ordered list of questions, rotating through the board like a real panel.
export function buildOfflinePlan(profile, total, bank = QUESTIONS) {
  const p = profileForTemplates(profile);
  const hp = hindiProfile(p); // details typed in English, in Hindi for the Hindi questions
  const isBihar = profile.exam === 'BPSC' || /bihar|बिहार/i.test(profile.state || '');
  const usable = (bank?.length ? bank : QUESTIONS).filter((q) => {
    if (q.cat === 'bihar' && !isBihar) return false;
    return (q.needs || []).every((f) => (p[f] || '').trim());
  });
  const byCat = {};
  for (const q of shuffle(usable)) (byCat[q.cat] ||= []).push(q);

  // Member order after the chair's opening: m1 → m2 → m3 → m4 → chair → m1 …
  const order = ['m1', 'm2', 'm3', 'm4', 'chair'];
  const plan = [];
  const used = new Set();
  let guard = 0;
  while (plan.length < total - 1 && guard++ < 200) {
    const member = order[plan.length % order.length];
    let areas = [...MEMBER_AREAS[member]];
    if (member === 'm1' && isBihar) areas = ['bihar', 'state', 'bihar'];
    let q = null;
    for (const cat of shuffle(areas)) {
      const pool = byCat[cat]?.filter((x) => !used.has(x.id));
      if (pool?.length) { q = pool[0]; break; }
    }
    if (!q) { // fall back to any unused question
      q = usable.find((x) => !used.has(x.id));
      if (!q) break;
    }
    used.add(q.id);
    plan.push({ member, id: q.id, cat: q.cat, en: fill(q.en, p), hi: fill(q.hi, hp) });
  }
  return [
    { member: 'chair', id: 'open', cat: 'daf', en: fill(OPENING.en, p), hi: fill(OPENING.hi, hp) },
    ...plan,
  ];
}

/* ---------------- BPSC rooms: real 70th-BPSC questions ---------------- */
// Only rows with a clean English + Hindi version (bpsc70_clean.js) are asked. Questions about
// *that* candidate's own background were left out there; subject questions ("use geology in
// administration") are kept only for candidates who studied that subject.
const SUBJECTS = /\b(geology|geography|physics|chemistry|maths?|mathematics|mechanical|electrical|civil engineering|computer science|engineering|sociology|anthropology|psir|political science|philosophy|psychology|economics|botany|zoology|agriculture|commerce|law|medical|mbbs|history optional|hindi literature|sahitya ke student|shahitya)\b|भूगोल|इतिहास|भौतिकी|साहित्य के/i;
const LANG_W = { en: { en: 3, hinglish: 1, hi: 0.3 }, hi: { hi: 3, hinglish: 2, en: 0.4 }, mixed: { hinglish: 3, en: 1.2, hi: 1 } };

function weightedTake(pool, n, weight, used) {
  const out = [];
  const items = pool.filter((q) => !used.has(q.id)).map((q) => ({ q, k: Math.pow(Math.random(), 1 / Math.max(0.01, weight(q))) }));
  items.sort((a, b) => b.k - a.k);
  for (const { q } of items) { if (out.length >= n) break; used.add(q.id); out.push(q); }
  return out;
}

export function buildRoomPlan(profile, total, room, bank = QUESTIONS) {
  if (profile.retry?.length) {
    const intro = { en: `Welcome back, ${profile.name || ''}. Let us revisit a few questions from your last interview.`, hi: `फिर से स्वागत है ${profile.name || ''}। पिछले साक्षात्कार के कुछ प्रश्न दोबारा देखते हैं।` };
    const ids = new Set(room.members.map((m) => m.id));
    return [{ member: 'chair', id: 'open', cat: 'daf', ...intro },
      ...profile.retry.map((q, i) => ({ member: ids.has(q.member) ? q.member : 'chair', id: 'retry' + i, cat: q.cat || 'general', en: q.question, hi: q.question, real: !!q.real }))];
  }
  if (room?.exam !== 'BPSC') return buildOfflinePlan(profile, total, bank);
  const p = profileForTemplates(profile);
  const hp = hindiProfile(p);
  const lw = LANG_W[profile.lang] || LANG_W.en;
  const mineSubj = `${profile.graduation || ''} ${profile.optional || ''}`.toLowerCase();
  const otherSubject = (t) => { const m = t.match(SUBJECTS); return m && !mineSubj.includes(m[0].toLowerCase().replace(/s$/, '')); };
  const real = BPSC70.filter((q) => q.clean && !otherSubject(q.en));
  const personal = (bank?.length ? bank : QUESTIONS).filter((q) => (q.needs || []).length && q.needs.every((f) => (p[f] || '').trim()) && q.source !== 'bpsc70');
  const used = new Set();
  const ids = room.members.map((m) => m.id);
  const others = ids.filter((id) => id !== 'chair');
  // Chairman ~40%, then each member in turn, as in the recorded boards.
  const nChair = Math.max(1, Math.round((total - 1) * 0.4));
  const per = Math.max(1, Math.floor((total - 1 - nChair) / others.length));
  const blocks = [['chair', nChair], ...others.map((id, i) => [id, i === others.length - 1 ? total - 1 - nChair - per * (others.length - 1) : per])];
  const plan = [{ member: 'chair', id: 'open', cat: 'daf', en: fill(OPENING.en, p), hi: fill(OPENING.hi, hp) }];
  for (const [member, n] of blocks) {
    if (n <= 0) continue;
    const nPersonal = Math.min(personal.length, Math.round(n * (member === 'chair' ? 0.4 : 0.25)));
    const mine = weightedTake(personal, nPersonal, () => 1, used).map((q) => ({ member, id: q.id, cat: q.cat, en: fill(q.en, p), hi: fill(q.hi, hp) }));
    const weight = (q) => (lw[q.lang] || 1) * (q.board === room.board ? 3 : 1) * (q.member === member ? 2.5 : 1) * (q.cat === 'bihar' ? 1.5 : 1);
    const theirs = weightedTake(real, n - mine.length, weight, used).map((q) => ({ member, id: q.id, cat: q.cat, en: q.en, hi: q.hi, real: true, board: q.board }));
    const block = [...mine, ...theirs];
    if (member === 'chair' && mine.length) block.unshift(block.splice(block.indexOf(mine[0]), 1)[0]); // chair starts from the DAF
    plan.push(...block);
  }
  return plan.slice(0, total);
}

export function closingLine(profile) {
  return { en: fill(CLOSING.en, profile), hi: fill(CLOSING.hi, profile) };
}

// Occasional follow-up on a substantive answer, as a real board does.
export function maybeFollowUp(answer, lastWasFollowUp) {
  const words = (answer || '').trim().split(/\s+/).filter(Boolean).length;
  if (lastWasFollowUp || words < 25 || Math.random() > 0.3) return null;
  const f = FOLLOW_UPS[Math.floor(Math.random() * FOLLOW_UPS.length)];
  return { ...f, id: 'fu', cat: 'followup' };
}

export const memberById = (id) => MEMBERS.find((m) => m.id === id) || MEMBERS[0];

/* ---------------- Online AI interviewer (via our server) ---------------- */

export async function aiAvailable() { return !!(await serverCaps()).configured; }

// history: [{member, question, answer}]
export async function aiNextQuestion(profile, history, nextMember, remaining) {
  const j = await aiNext({ profile, history: history.slice(-12), member: nextMember, remaining });
  if (!j?.question) throw new Error('empty');
  return { member: nextMember, id: 'ai', cat: j.category || 'ai', en: j.question, hi: j.question, ai: true };
}

export async function aiEvaluate(profile, turns, stats) {
  return aiEval({ profile, stats, history: turns.map((t) => ({ member: t.member, question: t.question, answer: t.answer, cat: t.cat, skipped: !!t.skipped })) });
}
