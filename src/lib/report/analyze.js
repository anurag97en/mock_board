// Offline interview analysis — runs on the device, no internet needed.
// It reads each transcript for the things boards reward (a clear view, reasons, a specific example,
// balance, a way forward, an officer's lens) and combines that with delivery (time, pace, fillers,
// how fast you started). It cannot judge whether facts are correct — the AI assessment does that.
import { sessionScores, countFillers, words } from '../scoring.js';

const R = (src) => new RegExp(src, 'i');
const SIG = {
  stance: R(String.raw`\b(i (think|believe|feel|would say|agree|disagree|am of the (view|opinion))|in my (view|opinion|understanding)|my (view|opinion|stand)|personally|mera (manna|maanna|vichar|kehna)|meri (raay|rai|samajh)|mere (hisab|hisaab|vichar) se|main (sahmat|asahmat)|मेरा मानना|मेरे विचार|मेरी राय|मैं सहमत|मैं असहमत|मेरे हिसाब|मेरी समझ)`),
  reasons: R(String.raw`\b(because|since|due to|reason|as a result|therefore|hence|thus|so that|which (means|leads|helps)|leads to|by (removing|reducing|ensuring|providing)|as it|firstly|secondly|first(ly)?,|kyunki|kyonki|kyuki|isliye|iske (karan|wajah)|karan|wajah|pehla|pahla|doosra|dusra)\b|क्योंकि|इसलिए|कारण|वजह|पहला|दूसरा|पहली|दूसरी`),
  example: R(String.raw`\b(for example|for instance|such as|e\.g|case of|like in|take the case|jaise ki|jaise|udaharan|misal)\b|जैसे|उदाहरण|मिसाल`),
  specifics: R(String.raw`\d|\b(article|section|act|scheme|yojana|mission|abhiyan|policy|supreme court|high court|commission|committee|report|survey|census|percent|crore|lakh|gdp|niti aayog|rbi|census)\b|योजना|अभियान|अधिनियम|अनुच्छेद|प्रतिशत|करोड़|लाख|आयोग|समिति|रिपोर्ट`),
  balance: R(String.raw`\b(however|but|on the other hand|at the same time|although|though|while|both|pros|cons|advantages?|disadvantages?|lekin|parantu|kintu|dusri (or|taraf)|saath hi|dono)\b|लेकिन|परंतु|किंतु|दूसरी ओर|दूसरी तरफ|साथ ही|दोनों`),
  wayForward: R(String.raw`\b(should|need to|needs to|must|way forward|solution|suggest|recommend|can be (done|solved|improved)|i would|i will|will ensure|chahiye|samadhan|upay|sujhav|aage ka rasta|karenge|karunga|karungi)\b|चाहिए|समाधान|उपाय|सुझाव|आगे|करूंगा|करूँगा|करूंगी|करेंगे`),
  adminLens: R(String.raw`\b(as (a|an|the) (dm|sdm|bdo|dsp|sp|officer|administrator|collector|district magistrate)|implementation|implement|monitor|monitoring|coordination|coordinate|stakeholders?|team|district|block|panchayat|ground level|field|grievance|prashasan|karyanvayan|nigrani|jila|prakhand)\b|जिला|प्रखंड|प्रशासन|कार्यान्वयन|निगरानी|पंचायत`),
  legal: R(String.raw`\b(constitution|article|law|rule|rules|act|court|fundamental|rights?|duty|duties|due process|samvidhan|kanoon|niyam|adhikar)\b|अनुच्छेद|संविधान|कानून|नियम|न्यायालय|अधिकार|कर्तव्य`),
  integrity: R(String.raw`\b(rule of law|fair|fairness|transparent|transparency|integrity|honest|honesty|impartial|accountab|ethic|conscience|public interest|imandari|nyay|nishpaksh|pardarshita)\b|ईमानदारी|न्याय|निष्पक्ष|पारदर्शिता|जनहित|नैतिक`),
  honesty: R(String.raw`\b(don'?t know|do not know|not sure|not aware|i am sorry|sorry,? sir|sorry,? ma'?am|nahi pata|nahin pata|jaankari nahi|yaad nahi)\b|नहीं पता|जानकारी नहीं|क्षमा|याद नहीं`),
};

const STOP = new Set(('the a an and or of to in on for is are was were be been it this that these those with as by at from what why how which who whom when where do does did your you yours i me my we our they their he she his her them can could would should will shall about into than then there here very also just only not no yes sir maam madam please tell us give explain describe some any more most such so if but '
  + 'kya kyu kyun kaise kaun kitna kitne kab kahan hai h hain ho hota hoti tha thi the aap aapka apka aapke apke aapki apki ki ka ke ko me mein se par pe bhi aur ya to toh bataiye bataye btaiye batao jante samjhate liye lie wala wali nahi ni yeh ye woh wo is us iska uska '
  + 'क्या क्यों कैसे कौन कितना कब कहाँ है हैं हो था थी थे आप आपका आपके आपकी की का के को में से पर भी और या तो बताइए लिए वाला नहीं यह ये वह वो इस उस').split(/\s+/));
const tokens = (t) => (String(t || '').toLowerCase().match(/[a-z][a-z'-]{2,}|[ऀ-ॿ]{2,}/g) || [])
  .filter((w) => !STOP.has(w)).map((w) => (/^[a-z]/.test(w) ? w.slice(0, 5) : w));
const devShare = (t) => { const d = (t.match(/[ऀ-ॿ]+/g) || []).length; const l = (t.match(/[A-Za-z]+/g) || []).length; return d + l ? d / (d + l) : 0; };

export const CAT_LABEL = {
  daf: 'You & your DAF', state: 'Home state', bihar: 'Bihar', education: 'Graduation', optional: 'Optional subject', work: 'Work experience',
  hobby: 'Hobbies', ethics: 'Ethics & situations', governance: 'Polity & governance', current: 'Current affairs', ir: 'International relations',
  economy: 'Economy', history: 'History', geography: 'Geography', science: 'Science & tech', security: 'Security', environment: 'Environment',
  culture: 'Culture & literature', society: 'Society', service: 'Civil services', followup: 'Follow-ups', general: 'General', ai: 'AI question',
};

export const QUALITIES = [
  ['alertness', 'Mental alertness'],
  ['assimilation', 'Critical powers of assimilation'],
  ['exposition', 'Clear and logical exposition'],
  ['balance', 'Balance of judgement'],
  ['depth', 'Variety and depth of interest'],
  ['leadership', 'Social cohesion and leadership'],
  ['integrity', 'Intellectual and moral integrity'],
];

const clamp = (x, a = 0, b = 10) => Math.max(a, Math.min(b, x));
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const rate = (xs, f) => (xs.length ? xs.filter(f).length / xs.length : 0);

export function analyzeAnswer(t, profile = {}) {
  const ans = t.answer || '';
  const w = words(ans).length;
  const s = {};
  for (const [k, rx] of Object.entries(SIG)) s[k] = rx.test(ans);
  const local = profile.district && new RegExp(profile.district.split(/[ ,]/)[0], 'i').test(ans);
  s.local = !!(local || /bihar|बिहार/i.test(ans) && profile.exam === 'BPSC');

  // relevance: overlap of content words — only judged when question and answer share a script
  const qT = tokens(t.question), aT = new Set(tokens(ans));
  const sameScript = Math.abs(devShare(t.question) - devShare(ans)) < 0.5;
  let relevance = null;
  const intro = t.qid === 'open' || ['daf', 'hobby', 'education', 'work', 'service'].includes(t.cat) && !/\b(view|opinion|should|agree)\b/i.test(t.question);
  if (sameScript && qT.length && w >= 8 && t.cat !== 'followup' && !intro) relevance = qT.filter((x) => aT.has(x)).length / Math.min(qT.length, 5);

  const situational = t.cat === 'ethics' || /what (will|would) you do|if you (are|were)|as (a|an) (dm|sdm|bdo|officer)|kya karenge|आप क्या करेंगे/i.test(t.question);
  const opinion = /\b(view|opinion|agree|should|right|justif|good or bad|pros|cons|kya sahi|sahi hai|aapki raay|aap kya sochte|उचित|सही है|राय)\b/i.test(t.question);
  const notes = [];
  let score;
  if (t.skipped) {
    score = 3.5;
    notes.push({ good: true, text: 'Admitting you don’t know is the right call when you genuinely don’t.' });
  } else {
    let st = (s.stance ? 2 : 0) + (s.reasons ? 2 : 0) + (s.example || s.specifics ? 2 : 0) + (s.balance ? 1.5 : 0) + (s.wayForward ? 1.5 : 0) + (s.adminLens || s.legal || s.local ? 1 : 0);
    if (situational) st = (s.stance || s.wayForward ? 2 : 0) + (s.wayForward ? 2 : 0) + (s.adminLens ? 2.5 : 0) + (s.legal || s.integrity ? 2.5 : 0) + (s.reasons ? 1 : 0);
    // About-you questions: clear facts, real motivation, a concrete detail — not debate structure
    if (intro && !situational) st = 3 + (s.reasons ? 2.5 : 0) + (s.specifics || s.example ? 2 : 0) + (s.adminLens || s.wayForward || s.local ? 1.5 : 0) + (w >= 35 ? 1 : 0);
    const lenF = w < 15 ? 0.5 : w < 30 ? 0.8 : w > 260 ? 0.85 : 1;
    score = 1 + st * 0.9 * lenF;
    if (relevance !== null && relevance < 0.1 && w > 40) { score -= 1.5; notes.push({ good: false, text: 'This may have drifted from what was asked — answer the exact question in your first sentence.' }); }
    const fp = w ? (t.metrics?.fillers || 0) / w * 100 : 0;
    if (fp > 5) score -= 0.5;
    score = clamp(score, 1, 10);

    if (!s.stance && !situational && opinion) notes.push({ good: false, text: 'State your view in the first line ("In my view…" / "मेरा मानना है…").' });
    if (s.stance) notes.push({ good: true, text: 'You stated a clear position.' });
    if (intro && !s.reasons && w >= 15) notes.push({ good: false, text: 'Say why — the board listens for your motivation, not just facts.' });
    if (!intro && !s.reasons && w >= 20) notes.push({ good: false, text: 'Give a reason (“because…”, “क्योंकि…”) so the board can follow your logic.' });
    if (s.example || s.specifics) notes.push({ good: true, text: 'You used a concrete example or fact.' });
    else if (w >= 20 && !intro) notes.push({ good: false, text: 'Add one specific — a scheme, a figure, an Article, or a local example.' });
    if (opinion && !s.balance) notes.push({ good: false, text: 'Acknowledge the other side (“however…”, “लेकिन…”) before concluding.' });
    if (situational && !s.wayForward) notes.push({ good: false, text: 'In a situation question, say exactly what you would do, step by step.' });
    if (situational && s.adminLens) notes.push({ good: true, text: 'You answered like an officer — action, coordination, follow-up.' });
    if (w < 15) notes.push({ good: false, text: 'Too brief — the board needs to see your thinking, not just the conclusion.' });
    if (w > 260) notes.push({ good: false, text: 'Long answer — cut to your view, two reasons and a way forward.' });
  }
  const latency = t.metrics?.latency;
  if (latency != null && latency > 7 && !t.skipped) notes.push({ good: false, text: `You took ${Math.round(latency)}s to start. A short bridge (“That’s an important issue, sir…”) buys time without silence.` });
  return { signals: s, relevance, situational, opinion, intro, score: round1(score), words: w, notes: notes.slice(0, 4) };
}

export function analyzeSession(session, history = []) {
  const p = session.profile || {};
  const exam = p.exam === 'BPSC' ? 'BPSC' : 'UPSC';
  const maxMarks = exam === 'BPSC' ? 120 : 275;
  const turns = session.turns || [];
  const perQ = turns.map((t, i) => ({ n: i + 1, ...t, ...analyzeAnswer(t, p) }));
  const answered = perQ.filter((q) => !q.skipped && q.words > 0);
  const delivery = sessionScores(turns, p.lang === 'en' ? 'en' : 'hi');

  // delivery extras
  const fillerCounts = {};
  for (const q of answered) {
    const txt = ' ' + (q.answer || '').toLowerCase().replace(/[.,!?।]/g, ' ') + ' ';
    for (const f of ['um', 'umm', 'uh', 'er', 'hmm', 'basically', 'actually', 'literally', 'you know', 'i mean', 'kind of', 'sort of', 'matlab', 'मतलब', 'यानी', 'yaani', 'हम्म', 'जो है']) {
      const m = txt.match(new RegExp('\\s' + f.replace(/\s+/g, '\\s+') + '(?=\\s)', 'g'));
      if (m) fillerCounts[f] = (fillerCounts[f] || 0) + m.length;
    }
  }
  const latencies = answered.map((q) => q.metrics?.latency).filter((x) => x != null);
  const allText = answered.map((q) => q.answer).join(' ');
  const deliveryX = {
    ...delivery.stats,
    latencyAvg: round1(avg(latencies)),
    topFillers: Object.entries(fillerCounts).sort((a, b) => b[1] - a[1]).slice(0, 5),
    hindiShare: Math.round(devShare(allText) * 100) || Math.round(rate(answered, (q) => /\b(hai|kya|ki|ke|nahi|aur|mein|karna)\b/i.test(q.answer)) * 100),
    totalWords: answered.reduce((s, q) => s + q.words, 0),
  };

  // seven personality qualities (UPSC's own list), estimated from the transcript
  const sig = (k) => rate(answered, (q) => q.signals[k]);
  const opinionQs = answered.filter((q) => q.opinion || q.cat === 'current' || q.cat === 'governance' || q.cat === 'economy');
  const sitQs = answered.filter((q) => q.situational || ['ethics', 'governance', 'society', 'bihar', 'state'].includes(q.cat));
  const judged = answered.filter((q) => q.relevance !== null);
  const cats = new Set(answered.map((q) => q.cat));
  const latencyScore = latencies.length ? clamp(10 - Math.max(0, avg(latencies) - 2) * 1.1, 2) : null;
  const q = {
    alertness: avg([latencyScore ?? 6.5, delivery.scores.composure].filter((x) => x != null)),
    assimilation: judged.length ? clamp(3 + avg(judged.map((x) => Math.min(1, x.relevance / 0.3))) * 7) : clamp(3 + sig('reasons') * 6),
    exposition: avg([clamp(2 + (sig('stance') * 0.5 + sig('reasons') * 0.5) * 8), delivery.scores.fluency, delivery.scores.brevity]),
    balance: clamp(2 + rate(opinionQs.length ? opinionQs : answered, (x) => x.signals.balance) * 8),
    depth: clamp(2 + (rate(answered, (x) => x.signals.example || x.signals.specifics) * 6) + Math.min(2, cats.size / 3)),
    leadership: (() => {
      const strict = answered.filter((x) => x.situational);
      const full = (x) => x.signals.wayForward && (x.signals.adminLens || x.signals.legal || x.signals.integrity);
      const broad = rate(sitQs.length ? sitQs : answered, (x) => x.signals.wayForward || x.signals.adminLens);
      return clamp(2 + (strict.length ? rate(strict, full) * 0.7 + broad * 0.3 : broad) * 8);
    })(),
    integrity: clamp(4 + rate(sitQs.length ? sitQs : answered, (x) => x.signals.integrity || x.signals.legal) * 4 + (perQ.some((x) => x.skipped || x.signals.honesty) ? 1.5 : 0.5)),
  };
  const qualities = QUALITIES.map(([key, label]) => ({ key, label, score: round1(answered.length ? q[key] : null), source: 'estimated' }));

  // topics
  const byCat = {};
  for (const x of perQ) (byCat[x.cat || 'general'] ||= []).push(x.score);
  const topics = Object.entries(byCat).map(([cat, xs]) => ({ cat, label: CAT_LABEL[cat] || cat, n: xs.length, avg: round1(avg(xs)) })).sort((a, b) => a.avg - b.avg);

  // overall + indicative marks
  const content = avg(perQ.map((x) => x.score)) ?? 0;
  const deliv = delivery.scores.overall ?? 0;
  const overall = round1(content * 0.6 + deliv * 0.4);
  const marks = indicativeMarks(overall, maxMarks);

  return {
    exam, maxMarks, perQ, qualities, topics, overall, content: round1(content), deliveryScore: deliv, marks,
    delivery: { scores: delivery.scores, ...deliveryX, tips: delivery.tips },
    priorities: priorities({ qualities, delivery: { ...delivery.scores, ...deliveryX }, perQ, answered }),
    retry: [...perQ].filter((x) => x.n > 1).sort((a, b) => a.score - b.score).slice(0, 4).map((x) => x.n),
    verdict: verdictFor(overall),
    trend: trendFrom(history, session, overall),
  };
}

export function indicativeMarks(overall10, max) {
  // Boards rarely go below ~35% or above ~80% of the maximum; map 0–10 into that band.
  const pct = 0.35 + clamp(overall10) / 10 * 0.45;
  const v = Math.round(pct * max);
  const spread = Math.round(max * 0.06);
  return { value: v, low: Math.max(0, v - spread), high: Math.min(max, v + spread), max };
}

function verdictFor(x) {
  if (x >= 8) return 'Board-ready: composed, structured and specific';
  if (x >= 6.5) return 'A solid interview — a few habits away from a strong one';
  if (x >= 5) return 'A fair start — structure and specifics will lift your marks';
  return 'Early days — build the basics of structure and delivery first';
}

function priorities({ qualities, delivery, perQ, answered }) {
  const out = [];
  const qv = Object.fromEntries(qualities.map((x) => [x.key, x.score ?? 10]));
  const pct = (f) => Math.round(rate(answered, f) * 100);
  const cand = [
    { gap: 10 - qv.exposition, title: 'Lead with your view, then reason', why: `Only ${pct((x) => x.signals.stance)}% of answers stated a clear view and ${pct((x) => x.signals.reasons)}% gave a reason.`, drill: 'Practise PREP for 10 questions a day: Point (one line) → Reason → Example → Point again — inside 60 seconds.' },
    { gap: 10 - qv.balance, title: 'Show both sides before you conclude', why: `Balance words (“however”, “लेकिन”) appeared in ${pct((x) => x.signals.balance)}% of answers.`, drill: 'Pick 5 contested issues (prohibition, freebies, reservation in promotion, lateral entry, AI jobs). For each, write one “for”, one “against”, one balanced conclusion.' },
    { gap: 10 - qv.depth, title: 'Add one specific to every answer', why: `${pct((x) => x.signals.example || x.signals.specifics)}% of answers had a scheme, number, Article or example.`, drill: 'Build a one-page fact sheet for your district and state: 5 schemes, 5 numbers, 3 local success stories. Quote one in each answer.' },
    { gap: 10 - qv.leadership, title: 'Answer situations like an officer', why: `${pct((x) => x.signals.wayForward || x.signals.adminLens)}% of answers ended with action or an administrative step.`, drill: 'For situational questions use: immediate action → legal basis → people involved → follow-up. Try 3 DM/SDM scenarios daily.' },
    { gap: 10 - qv.alertness, title: 'Start your answer sooner', why: delivery.latencyAvg ? `You took ${delivery.latencyAvg}s on average before your first word.` : 'Long pauses before answering read as uncertainty.', drill: 'Use a bridge line (“That’s an important question, sir/ma’am…”) and start within 3 seconds. Practise with a timer.' },
    { gap: 10 - (delivery.fluency ?? 10), title: 'Cut the fillers', why: delivery.topFillers?.length ? `Most frequent: ${delivery.topFillers.map(([w, n]) => `“${w}” ×${n}`).join(', ')}.` : 'Fillers make you sound less sure than you are.', drill: 'Record a 2-minute answer daily and replace every filler with a one-second silent pause.' },
    { gap: 10 - (delivery.brevity ?? 10), title: 'Fit answers to 30–90 seconds', why: `Your answers averaged about ${delivery.avgSec}s.`, drill: 'Answer 10 questions with a 60-second timer; stop when it rings even mid-sentence.' },
    { gap: 10 - qv.assimilation, title: 'Answer the exact question first', why: 'Some answers drifted from the words of the question.', drill: 'Repeat the key word of the question in your first sentence before expanding.' },
  ];
  if (perQ.filter((x) => x.skipped).length > 2) cand.push({ gap: 4, title: 'Close the knowledge gaps', why: `You couldn’t answer ${perQ.filter((x) => x.skipped).length} questions.`, drill: 'Revise your DAF (district, hobbies, graduation) and the last 3 months of state and national news.' });
  cand.sort((a, b) => b.gap - a.gap);
  for (const c of cand) if (c.gap > 1.5 && out.length < 3) out.push(c);
  return out.length ? out : [{ title: 'Keep the habit', why: 'No major gaps found in delivery or structure.', drill: 'Move to a tougher board room and turn on the AI interviewer for unfamiliar follow-ups.' }];
}

function trendFrom(history, session, overall) {
  const prev = history.filter((s) => s.id !== session.id && s.report?.overall != null && s.profile?.exam === session.profile?.exam)
    .sort((a, b) => a.startedAt - b.startedAt).slice(-7)
    .map((s) => ({ at: s.startedAt, overall: s.report.overall }));
  return [...prev, { at: session.startedAt, overall }];
}

// Merge the AI's board-style assessment over the offline estimate.
export function mergeAI(report, ai) {
  if (!ai || ai.error) return report;
  const r = { ...report, ai };
  if (ai.qualities) {
    r.qualities = report.qualities.map((q) => {
      const hit = ai.qualities[q.label] ?? ai.qualities[q.key];
      const score = typeof hit === 'object' ? Number(hit?.score) : Number(hit);
      return Number.isFinite(score) ? { ...q, score: round1(score), evidence: typeof hit === 'object' ? hit.evidence : undefined, source: 'ai' } : q;
    });
  }
  if (Array.isArray(ai.perQuestion)) {
    r.perQ = report.perQ.map((q) => {
      const a = ai.perQuestion.find((x) => Number(x.n) === q.n);
      return a ? { ...q, ai: a, score: Number.isFinite(Number(a.score)) ? round1((Number(a.score) * 0.7) + q.score * 0.3) : q.score } : q;
    });
  }
  const content = avg(r.perQ.map((x) => x.score)) ?? report.content;
  const qAvg = avg(r.qualities.map((x) => x.score).filter((x) => x != null)) ?? content;
  r.overall = round1(content * 0.45 + qAvg * 0.25 + report.deliveryScore * 0.3);
  r.marks = Number.isFinite(Number(ai.indicativeMarks)) && Number(ai.indicativeMarks) <= report.maxMarks
    ? (() => { const v = Math.round(Number(ai.indicativeMarks)), sp = Math.round(report.maxMarks * 0.06); return { value: v, low: Math.max(0, v - sp), high: Math.min(report.maxMarks, v + sp), max: report.maxMarks }; })()
    : indicativeMarks(r.overall, report.maxMarks);
  r.verdict = ai.verdict || verdictFor(r.overall);
  return r;
}
