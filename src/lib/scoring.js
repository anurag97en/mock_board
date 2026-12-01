// Offline, heuristic delivery feedback. It measures *how* you answered (length, pace,
// fillers, honesty about not knowing) — not whether the content is correct.

const FILLERS_EN = ['um', 'umm', 'uh', 'uhh', 'er', 'erm', 'hmm', 'basically', 'actually', 'literally', 'you know', 'i mean', 'kind of', 'sort of'];
const FILLERS_HI = ['मतलब', 'हम्म', 'अं', 'अम्म', 'वो क्या है', 'क्या कहते हैं', 'matlab', 'yaani', 'यानी', 'जो है'];

export function words(text) { return (text || '').trim().split(/\s+/).filter(Boolean); }

export function countFillers(text) {
  const t = ' ' + (text || '').toLowerCase().replace(/[.,!?।]/g, ' ') + ' ';
  let n = 0;
  for (const f of [...FILLERS_EN, ...FILLERS_HI]) {
    const re = new RegExp('(?:^|\\s)' + f.replace(/\s+/g, '\\s+') + '(?=\\s)', 'g');
    n += (t.match(re) || []).length;
  }
  return n;
}

// seconds = whole answer window; speakSeconds = first word → last word (excludes the thinking
// pause before speaking and the silence wait at the end), used for pace and brevity when known.
export function turnMetrics(answer, seconds, speakSeconds = 0) {
  const w = words(answer).length;
  const talk = speakSeconds > 3 ? speakSeconds : seconds;
  return {
    words: w,
    seconds: Math.round(seconds),
    speakSeconds: Math.round(talk),
    wpm: talk > 3 && w ? Math.round(w / (talk / 60)) : 0,
    fillers: countFillers(answer),
  };
}

const clamp = (x, a = 0, b = 10) => Math.max(a, Math.min(b, x));

// Score how close a value is to an ideal band.
function band(x, lo, hi, falloff) {
  if (x >= lo && x <= hi) return 10;
  const d = x < lo ? lo - x : x - hi;
  return clamp(10 - (d / falloff) * 10);
}

export function sessionScores(turns, lang) {
  const answered = turns.filter((t) => !t.skipped && t.metrics.words > 0);
  const skipped = turns.filter((t) => t.skipped).length;
  const n = Math.max(answered.length, 1);
  const avgWords = answered.reduce((s, t) => s + t.metrics.words, 0) / n;
  // Typed answers: estimate speaking time from length (~130 words/min) instead of typing time.
  const effSec = (t) => (t.via === 'typed' ? t.metrics.words / 2.2 : (t.metrics.speakSeconds || t.metrics.seconds));
  const avgSec = answered.reduce((s, t) => s + effSec(t), 0) / n;
  const paced = answered.filter((t) => t.metrics.wpm > 0 && t.via !== 'typed');
  const avgWpm = paced.reduce((s, t) => s + t.metrics.wpm, 0) / Math.max(paced.length, 1);
  const totalWords = answered.reduce((s, t) => s + t.metrics.words, 0);
  const fillers = answered.reduce((s, t) => s + t.metrics.fillers, 0);
  const fillerPer100 = totalWords ? (fillers / totalWords) * 100 : 0;
  const tooLong = answered.filter((t) => effSec(t) > 120).length;
  const tooShort = answered.filter((t) => t.metrics.words < 15).length;

  // Hindi speech is typically a little slower in words/minute than English.
  const [pLo, pHi] = lang === 'en' ? [110, 165] : [95, 150];

  const scores = {
    brevity: Math.round(band(avgSec, 30, 90, 40)),
    pace: paced.length ? Math.round(band(avgWpm, pLo, pHi, 60)) : null,
    fluency: Math.round(clamp(10 - fillerPer100 * 1.5)),
    composure: Math.round(clamp(10 - Math.max(0, skipped - 2) * 1.5 - tooShort * 0.8)),
  };
  const vals = Object.values(scores).filter((v) => v !== null);
  scores.overall = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;

  const tips = [];
  if (avgSec > 90) tips.push('Your answers average over 90 seconds. Boards value crisp answers: state your view in the first sentence, give one or two reasons, then stop.');
  if (avgSec < 25 && answered.length) tips.push('Answers are very short. Add a reason, an example, or a way forward so the board sees your thinking.');
  if (tooLong) tips.push(`${tooLong} answer(s) ran past two minutes. Watch for the board losing interest — pause and let them follow up.`);
  if (fillerPer100 > 3) tips.push('Noticeable filler words (um, basically, matlab…). A short silent pause sounds more composed than a filler.');
  if (paced.length && avgWpm > pHi) tips.push('You speak fast. Slow down slightly — it signals confidence and helps the board follow.');
  if (paced.length && avgWpm && avgWpm < pLo - 15) tips.push('Your pace is slow; long gaps can read as uncertainty. Practise speaking key points in one flow.');
  if (skipped > 2) tips.push('You said "I don\'t know" several times. Honesty is right, but on opinion questions try to offer a reasoned view.');
  if (skipped > 0 && skipped <= 2) tips.push('Saying "I don\'t know, sir/ma\'am" when you genuinely don\'t is fine — the board respects honesty over guesswork.');
  if (!tips.length) tips.push('Delivery looks balanced. Next, check content: are your answers balanced, specific to your state/district, and constitutionally grounded?');

  return { scores, stats: { answered: answered.length, skipped, avgWords: Math.round(avgWords), avgSec: Math.round(avgSec), avgWpm: Math.round(avgWpm), fillerPer100: Math.round(fillerPer100 * 10) / 10 }, tips };
}
