// AI interviewer + evaluator. Provider: Groq (free) by default; Gemini or Anthropic optional.
import BPSC70 from '../lib/bpsc70.mjs';
import { json, handle, requireUser, checkAndCount, aiJSON, aiProvider, sttConfigured, authConfigured } from '../lib/server.mjs';

const MEMBER_ROLES = {
  chair: 'Chairperson — a senior, calm former secretary-level officer. Asks about motivation, personality, service choice and broad questions; keeps the interview moving.',
  m1: 'Member 1 — focuses on the candidate\'s home state and district: geography, economy, culture, local administration, schemes on the ground.',
  m2: 'Member 2 — academic: probes the graduation subject, optional subject and work experience, and links them to governance.',
  m3: 'Member 3 — current affairs, economy and international relations; likes "what is your view" questions and counter-arguments.',
  m4: 'Member 4 — ethics, integrity and situational judgement ("you are the DM and…"), plus hobbies and extracurriculars.',
};

function profileText(p = {}) {
  const f = (k, label) => (p[k] ? `${label}: ${String(p[k]).slice(0, 200)}\n` : '');
  return f('name', 'Name') + f('exam', 'Exam') + f('state', 'Home state') + f('district', 'Home district') +
    f('graduation', 'Graduation') + f('optional', 'Optional subject') + f('work', 'Work experience') +
    f('hobby', 'Hobbies') + f('service', 'Service preference') + f('notes', 'Other notes');
}
// Real 70th-BPSC questions as style examples: same board first, same seat (chair/member) preferred.
function bpscExamples(board, member, n = 14) {
  const rows = BPSC70.filter((r) => r[6] === 1);
  const score = (r) => (r[1] === board ? 3 : 1) * (r[2] === member ? 2 : 1) * Math.random();
  return rows.map((r) => [score(r), r]).sort((a, b) => b[0] - a[0]).slice(0, n).map(([, r]) => `- ${r[5]}`).join('\n');
}

const langRule = (lang) => lang === 'hi'
  ? 'Ask the question in formal, clear Hindi (Devanagari script), as a Hindi-medium board would.'
  : lang === 'mixed' ? 'Ask the question in simple English. The candidate may answer in Hindi or Hinglish.' : 'Ask the question in clear Indian English.';
const historyText = (h = []) => h.map((x, i) => `Q${i + 1} (${x.member}): ${String(x.question).slice(0, 500)}\nA: ${String(x.answer || '(no answer)').slice(0, 1500)}`).join('\n\n');

export default async (req) => handle(async () => {
  if (req.method === 'GET') {
    return json({ ok: true, configured: !!aiProvider(), provider: aiProvider() || null, stt: sttConfigured(), accounts: authConfigured() });
  }
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const user = await requireUser(req);
  const body = await req.json().catch(() => ({}));
  const { mode, profile = {}, history = [], member = 'chair', remaining = 5 } = body;
  if (!Array.isArray(history) || history.length > 40) return json({ error: 'bad history' }, 400);
  const exam = profile.exam === 'BPSC' ? 'BPSC (Bihar Public Service Commission) interview board' : 'UPSC Civil Services Personality Test board';

  if (mode === 'next') {
    await checkAndCount(user, 'ai_call');
    const bpsc = profile.exam === 'BPSC';
    const seat = bpsc ? 'The board is a Chairman and three members' : 'The board has five members';
    const examples = bpsc ? `\n\nReal questions recently asked by ${profile.board ? 'the ' + profile.board + ' board and other ' : ''}70th BPSC boards — match their style, directness and mix of Bihar, current affairs, polity and situational questions (do not copy them verbatim):\n${bpscExamples(profile.board, member)}\nThese examples are candidates' rough notes, often in chat-style Roman Hinglish. Copy their topics and directness, not their spelling or script: your question is read aloud by a text-to-speech voice, so it must be well-formed. ${profile.lang === 'hi' ? 'Write it entirely in Devanagari; never write Hindi words in Roman letters.' : 'Write it in proper English; never write Hindi words in Roman letters.'}` : '';
    const system = `You are role-playing one member of a ${exam} in India. ${seat}; you are speaking now as:\n${MEMBER_ROLES[member] || MEMBER_ROLES.chair}\n\nRules:\n- Ask exactly ONE question, 1–2 sentences, conversational, the way a real board member speaks.\n- Base it on the candidate's details (like their DAF) and what they said earlier. About a third of the time, follow up on or gently challenge the previous answer.\n- Never repeat an earlier question. No feedback, praise or answers.\n- Be fair, polite and probing. No partisan opinions; ask for balanced views.\n- ${profile.exam === 'BPSC' ? 'Prefer Bihar-specific context where natural.' : 'Mix national, state and personal topics.'}\n- ${langRule(profile.lang)}\n${remaining <= 1 ? '- This is one of the last questions; make it broad and reflective.\n' : ''}Reply ONLY with JSON: {"question": "...", "category": "daf|state|education|optional|work|hobby|ethics|current|ir|economy|governance|followup"}${examples}`;
    const out = await aiJSON(system, `Candidate details:\n${profileText(profile)}\nInterview so far:\n${historyText(history.slice(-12)) || '(none yet)'}\n\nYour next question:`, 300);
    return json({ question: String(out.question || '').trim(), category: out.category || 'ai' });
  }

  if (mode === 'evaluate') {
    await checkAndCount(user, 'ai_call');
    const max = profile.exam === 'BPSC' ? 120 : 275;
    const qualities = ['Mental alertness', 'Critical powers of assimilation', 'Clear and logical exposition', 'Balance of judgement', 'Variety and depth of interest', 'Social cohesion and leadership', 'Intellectual and moral integrity'];
    const writeIn = profile.lang === 'hi' ? 'Hindi (Devanagari)' : profile.lang === 'mixed' ? 'simple English (Hindi terms are fine)' : 'English';
    const stats = body.stats ? `\nDelivery measured on device: average answer ${body.stats.avgSec}s, ${body.stats.avgWpm || '—'} words/min, ${body.stats.fillerPer100} fillers per 100 words, ${body.stats.latencyAvg ?? '—'}s average pause before answering, ${body.stats.skipped} "don't know".` : '';
    const system = `You are the chairperson of a ${exam}, writing a private, candid assessment after a MOCK interview, the way a senior mentor would. Assess the candidate's personality as the Commission does: ${qualities.join('; ')}.
Rules:
- Base every judgement on what the candidate actually said. For each quality give "evidence": a short paraphrase or quote (max 20 words) from their answers.
- Check facts. If an answer is factually wrong or misses the key point, say so plainly in "missed".
- For EVERY question give: score 0-10, verdict (strong|adequate|weak), whatWorked (one line or ""), missed (0-3 short points), betterAnswer (3-4 short bullet points a strong candidate would cover — content, not generic advice).
- "I don't know" is honest; score it 3-4 and give the betterAnswer anyway.
- Transcripts come from speech recognition: ignore spelling/grammar errors; Hinglish is acceptable.
- indicativeMarks is your realistic mark out of ${max} for this performance (boards rarely give below 35% or above 80%).
- Write in ${writeIn}.
Reply ONLY with JSON:
{"verdict":"one-line headline","summary":"3-4 sentences","qualities":{${qualities.map((q) => `"${q}":{"score":0-10,"evidence":"..."}`).join(',')}},"perQuestion":[{"n":1,"score":0-10,"verdict":"strong|adequate|weak","whatWorked":"...","missed":["..."],"betterAnswer":["..."]}],"strengths":["..."],"improvements":["..."],"practicePlan":[{"focus":"...","drill":"..."}],"indicativeMarks":0}`;
    const transcript = history.map((h, i) => `Q${i + 1} [${h.member}${h.cat ? ', ' + h.cat : ''}]: ${String(h.question).slice(0, 500)}\nA${i + 1}: ${h.skipped ? "(said they don't know) " : ''}${String(h.answer || '(no answer)').slice(0, 1800)}`).join('\n\n');
    const out = await aiJSON(system, `Candidate details:\n${profileText(profile)}${stats}\n\nTranscript:\n${transcript}`, 4500);
    return json(out);
  }
  return json({ error: 'unknown mode' }, 400);
});
