// Voice layer: board speaks (SpeechSynthesis), candidate answers (SpeechRecognition + MediaRecorder).
// - SpeechSynthesis uses voices installed on the device, so it works offline when a local voice exists.
// - SpeechRecognition in Chrome/Edge normally streams to a cloud service (needs internet).
//   Newer Chrome supports on-device recognition (processLocally); we use it when available.
//   If recognition is unavailable, the candidate can still type, and audio is still recorded.

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export const langCode = (lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN');
// For "mixed", questions are in English but answers are recognised as Hindi (hi-IN handles Hinglish reasonably).
export const answerLang = (lang) => (lang === 'en' ? 'en-IN' : 'hi-IN');
export const questionLang = (lang) => (lang === 'hi' ? 'hi' : 'en');

/* ---------------- Text to speech ---------------- */
let voicesCache = [];
function loadVoices() {
  voicesCache = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  return voicesCache;
}
if (window.speechSynthesis) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

// How human a voice sounds, best first. Edge's "Natural" voices (Swara, Madhur, Neerja, Prabhat…)
// and Chrome's Google voices are neural; the old Windows desktop voices (Kalpana, Hemant, Heera,
// Ravi) are robotic and were being picked first because they're local.
export function voiceQuality(v) {
  const n = v?.name || '';
  if (/natural|neural/i.test(n)) return 3;
  if (/google|premium|enhanced|siri/i.test(n)) return 2;
  if (/online/i.test(n)) return 2;
  return 1;
}
// Edge names its Hindi voices in Devanagari on Hindi-capable systems ("Microsoft स्वरा Online (Natural)").
const FEMALE_VOICE = /female|swara|स्वरा|kalpana|heera|lekha|neerja|aditi|priya|veena|aashi|aarti|आरती|ananya|अनन्या|kavya|काव्या|google हिन्दी/i;
const MALE_VOICE = /\bmale\b|madhur|मधुर|hemant|ravi\b|prabhat|rishi|aarav|आरव|arjun|अर्जुन|kunal|कुणाल|rehaan|रेहान/i;
export const voiceSex = (v) => (FEMALE_VOICE.test(v?.name || '') ? 'f' : MALE_VOICE.test(v?.name || '') ? 'm' : null);

// Rank: sound quality first, then the exact accent (en-IN over en-GB), then offline-capable.
// So Edge picks its natural Indian voices, and Chrome picks a Google voice over a robotic en-IN one.
const voiceRank = (v, code) => voiceQuality(v) * 10 + (v.lang?.replace('_', '-') === code ? 5 : 0) + (v.localService ? 1 : 0);

export function voicesFor(code) {
  const all = voicesCache.length ? voicesCache : loadVoices();
  const base = code.split('-')[0].toLowerCase();
  const list = all.filter((v) => v.lang?.toLowerCase().startsWith(base));
  return [...list].sort((a, b) => voiceRank(b, code) - voiceRank(a, code));
}

// One voice per board member: the best tier available, the member's sex when that tier has it,
// different members of the same sex spread across that tier's voices.
export function pickVoice(lang, { female = null, index = 0 } = {}) {
  const vs = voicesFor(lang).filter((v) => navigator.onLine || v.localService);
  if (!vs.length) return { voice: null, matched: false };
  const tier = (v) => voiceRank(v, lang) - (v.localService ? 1 : 0);
  const top = vs.filter((v) => tier(v) === tier(vs[0]));
  const same = female === null ? [] : top.filter((v) => voiceSex(v) === (female ? 'f' : 'm'));
  const pool = same.length ? same : top;
  return { voice: pool[index % pool.length], matched: same.length > 0 };
}

export function ttsSupported() { return 'speechSynthesis' in window; }

export function speak(text, { lang = 'en-IN', rate = 0.95, voiceIndex = 0, female = null } = {}) {
  return new Promise((resolve) => {
    if (!ttsSupported()) return resolve(false);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const { voice, matched } = pickVoice(lang, { female, index: voiceIndex });
    if (voice) u.voice = voice;
    // Natural voices sound wrong when pitch-shifted, so keep their own pitch. Only when no voice
    // of the member's sex exists (e.g. Chrome has a single female Hindi voice) shift it a little.
    const vs = voiceSex(voice);
    u.pitch = matched || female === null || !vs ? 1 : female ? 1.12 : 0.86;
    u.rate = rate;
    let done = false;
    const finish = (ok) => { if (!done) { done = true; clearInterval(keepAlive); resolve(ok); } };
    u.onend = () => finish(true);
    u.onerror = () => finish(false);
    // Chrome's Google voices stop long utterances after ~15s; nudge them. Other voices don't need it
    // and the pause/resume can make them stutter.
    const keepAlive = setInterval(() => {
      if (!speechSynthesis.speaking) return finish(true);
      if (/google/i.test(voice?.name || '')) { speechSynthesis.pause(); speechSynthesis.resume(); }
    }, 10000);
    // Safety timeout in case onend never fires.
    setTimeout(() => finish(true), Math.max(6000, text.length * 110));
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() { if (ttsSupported()) speechSynthesis.cancel(); }

/* ---------------- Speech recognition ---------------- */
export function sttSupported() { return !!SR; }
// Brave has the speech-recognition API but blocks the service behind it, and ships only the
// system's robotic voices.
export const isBrave = () => !!navigator.brave;

// Returns 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported'
export async function localSttStatus(code) {
  if (!SR || typeof SR.available !== 'function') return 'unsupported';
  try { return await SR.available({ langs: [code], processLocally: true }); }
  catch { return 'unsupported'; }
}

export async function installLocalStt(codes) {
  if (!SR || typeof SR.install !== 'function') return false;
  try { return await SR.install({ langs: codes, processLocally: true }); }
  catch { return false; }
}

export class Listener {
  constructor({ lang, onText, onState }) {
    this.lang = lang;
    this.onText = onText;       // (finalText, interimText)
    this.onState = onState;     // ('listening'|'idle'|'error', message)
    this.finalText = '';
    this.active = false;
    this.rec = null;
    this.lastHeard = 0;
    this.firstHeard = 0;
    this.useLocal = false;
  }

  async prepare() {
    if (!SR) return false;
    // Offline → only works if on-device model is available.
    // Online → cloud recognition (best accuracy, esp. Hindi). Offline → on-device model if installed.
    if (navigator.onLine) { this.useLocal = false; return true; }
    const status = await localSttStatus(this.lang);
    this.useLocal = status === 'available';
    return this.useLocal;
  }

  // keep: resuming after a pause, so the words already spoken stay part of the answer.
  async start({ keep = false } = {}) {
    if (!SR) return false;
    if (this.active) return true; // already listening (e.g. a double click)
    const ok = await this.prepare();
    if (!ok) { this.onState?.('error', 'offline-no-model'); return false; }
    this.active = true;
    this.retries = 0;
    if (!keep) { this.finalText = ''; this.firstHeard = 0; }
    this.lastHeard = 0; // silence auto-finish waits until they speak again
    this._spawn();
    return true;
  }

  _spawn() {
    const rec = new SR();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    if (this.useLocal) { try { rec.processLocally = true; } catch {} }
    rec.onstart = () => { if (this.rec === rec && this.active) this.onState?.('listening'); };
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.finalText += (this.finalText ? ' ' : '') + r[0].transcript.trim();
        else interim += r[0].transcript;
      }
      this.lastHeard = Date.now();
      this.retries = 0; // the service is working
      if (!this.firstHeard) this.firstHeard = this.lastHeard;
      this.onText?.(this.finalText, interim);
    };
    rec.onerror = (e) => {
      if (this.rec !== rec) return; // an older session, already replaced
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      const stop = (kind) => { this.active = false; this.onState?.('error', kind, e.error); };
      if (e.error === 'network' && !this.useLocal) {
        if (!navigator.onLine) return stop('network');
        // Online but the speech service failed. Brave always blocks it; elsewhere it can be a
        // passing hiccup, so try again a couple of times before telling the candidate.
        if (!isBrave() && this.retries < 2) { this.retries++; this.retryDelay = 900 * this.retries; return; }
        return stop('service');
      }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') return stop('denied');
      if (e.error === 'language-not-supported') return stop('service');
      if (e.error === 'audio-capture') return stop('nomic');
      this.onState?.('error', e.error, e.error);
    };
    // Chrome ends sessions on its own after pauses; restart while the answer is still in progress.
    rec.onend = () => {
      if (this.rec !== rec) return; // a newer session has already started
      const wait = this.retryDelay || 150; this.retryDelay = 0;
      if (this.active) { setTimeout(() => this.active && this.rec === rec && this._spawn(), wait); }
      else this.onState?.('idle');
    };
    this.rec = rec;
    try { rec.start(); } catch { /* already started */ }
  }

  stop() {
    this.active = false;
    try { this.rec?.stop(); } catch {}
    return this.finalText;
  }
}

/* ---------------- Audio recording ---------------- */
export class Recorder {
  constructor() { this.stream = null; this.mr = null; this.chunks = []; }
  async init() {
    if (this.stream) return true;
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      return true;
    } catch { return false; }
  }
  start() {
    if (!this.stream || typeof MediaRecorder === 'undefined') return;
    this.chunks = [];
    try {
      const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported?.(m));
      this.mr = new MediaRecorder(this.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
      this.mr.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.mr.start();
    } catch { this.mr = null; }
  }
  stop() {
    return new Promise((resolve) => {
      if (!this.mr || this.mr.state === 'inactive') return resolve(null);
      this.mr.onstop = () => resolve(new Blob(this.chunks, { type: this.mr.mimeType || 'audio/webm' }));
      this.mr.stop();
    });
  }
  release() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; }
}
