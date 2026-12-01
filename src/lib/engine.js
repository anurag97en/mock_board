// Interview engine: runs the board's question loop and voice I/O, and reports state to React.
import { speak, stopSpeaking, sttSupported, isBrave, Listener, Recorder, answerLang, questionLang, langCode } from './speech.js';
import { WhisperLive, whisperSupported } from './whisperLive.js';
import { serverCaps } from './remote.js';
import { buildRoomPlan, closingLine, maybeFollowUp, aiAvailable, aiNextQuestion } from './interviewer.js';
import { ROOMS, memberOf } from '../three/rooms.js';
import { turnMetrics } from './scoring.js';

export const QCOUNT = { 10: 6, 20: 12, 30: 18 };
// Time to answer one question: up to a minute by voice, longer when typing.
export const ANSWER_LIMIT_S = 60, TYPED_LIMIT_S = 180;

// Speak romanised Hinglish naturally: expand chat-style short forms, pick a Hindi voice.
const DEV = /[ऀ-ॿ]/;
const HINGLISH = /\b(kya|kyu|kyun|kaise|kaun|kitne|kitna|aap|hai|h|hain|tha|kr|kar|karte|ke|ki|ko|me|mein|se|bataiye|btaiye|bataye|jante|liye|sakte|hota|hoti|nahi|ni|kis|kab|kahan)\b/gi;
const SHORT = { h: 'hai', hn: 'hain', k: 'ke', kr: 'kar', krte: 'karte', krna: 'karna', krne: 'karne', rhe: 'rahe', rha: 'raha', rhi: 'rahi', btaiye: 'bataiye', btaye: 'bataiye', btao: 'batao', ni: 'nahi', nhi: 'nahi', q: 'kyu', v: 'bhi', bht: 'bahut', jada: 'zyada', jyada: 'zyada', kl: 'kal', yr: 'year', govt: 'government', sb: 'sab', hmm: '' };
// Short forms are only expanded in romanised Hinglish: in English, "v", "k" or "h" are just letters.
export function speechText(t) {
  const hinglish = !DEV.test(t) && (t.match(HINGLISH) || []).length >= 2;
  const s = t.replace(/\.\.+/g, ', ');
  return (hinglish ? s.replace(/\b([A-Za-z]+)\b/g, (w) => (SHORT[w.toLowerCase()] ?? w)) : s).replace(/\s+/g, ' ').trim();
}
export function speechLang(t, fallback) {
  if (DEV.test(t)) return 'hi-IN';
  if ((t.match(HINGLISH) || []).length >= 2) return 'hi-IN';
  return fallback;
}

export class InterviewEngine {
  constructor(profile, { onUpdate, getTyped, onDone, aiOk, bank, room }) {
    this.p = profile;
    this.onUpdate = onUpdate;
    this.getTyped = getTyped;
    this.onDone = onDone;
    this.total = QCOUNT[profile.duration] || 12;
    this.useAI = !!(profile.useAI && aiOk);
    this.room = room || ROOMS[profile.room] || (profile.exam === 'BPSC' ? ROOMS.ganga : ROOMS.upsc);
    this.plan = buildRoomPlan(profile, this.total, this.room, bank);
    if (profile.retry?.length) { this.total = this.plan.length; this.useAI = false; }
    this.turns = [];
    this.id = 's' + Date.now();
    this.startedAt = Date.now();
    this.recorder = new Recorder();
    this.running = false;
    this.ctl = null;
    this.sttBlocked = null; // 'service' once voice input is known not to work in this browser
  }

  emit(patch) { this.onUpdate?.(patch); }

  // Live microphone loudness (0..1) — drives the candidate avatar's mouth.
  setupMeter() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ac = new AC();
      const src = this.ac.createMediaStreamSource(this.recorder.stream);
      this.analyser = this.ac.createAnalyser(); this.analyser.fftSize = 512;
      src.connect(this.analyser);
      this.meterBuf = new Uint8Array(this.analyser.fftSize);
      this.ac.resume?.();
    } catch { this.analyser = null; }
  }
  micLevel() {
    if (!this.analyser) return 0;
    this.analyser.getByteTimeDomainData(this.meterBuf);
    let sum = 0;
    for (const v of this.meterBuf) { const x = (v - 128) / 128; sum += x * x; }
    return Math.sqrt(sum / this.meterBuf.length);
  }
  memberInfo(id) {
    const m = memberOf(this.room, id);
    const f = m.sex === 'f';
    // Members of the same sex get different voices where the device has more than one.
    const voiceIndex = this.room.members.filter((x) => x.sex === m.sex).findIndex((x) => x.id === m.id);
    return { id: m.id, label: this.p.lang === 'hi' ? m.label.hi : m.label.en, rate: m.age === 'senior' ? 0.92 : 0.97, female: f, voiceIndex };
  }
  say(text, m) {
    return speak(speechText(text), { lang: speechLang(text, langCode(questionLang(this.p.lang))), rate: m.rate, voiceIndex: m.voiceIndex, female: m.female });
  }
  t(en, hi) { return this.p.lang === 'hi' ? hi : en; }

  async start() {
    this.running = true;
    if (this.p.useAI && !this.useAI && !this.p.retry?.length && navigator.onLine) this.useAI = await aiAvailable();
    this.emit({
      phase: 'thinking', question: this.t('Preparing the board…', 'बोर्ड तैयार हो रहा है…'), speaker: null,
      hint: this.useAI
        ? this.t('AI interviewer (online). Ctrl+Enter finishes an answer.', 'एआई साक्षात्कारकर्ता (ऑनलाइन)। उत्तर पूरा करने के लिए Ctrl+Enter दबाएँ।')
        : this.t(`Built-in question bank${navigator.onLine ? '' : ' (offline)'}. Ctrl+Enter finishes an answer.`, `अंतर्निहित प्रश्न बैंक${navigator.onLine ? '' : ' (ऑफ़लाइन)'}। उत्तर पूरा करने के लिए Ctrl+Enter दबाएँ।`),
    });
    const micOk = await this.recorder.init();
    if (!micOk) this.emit({ micBlocked: true });
    else this.setupMeter();
    // Fast, accurate Whisper transcription when the server has a Groq key (see README).
    this.useWhisper = micOk && whisperSupported() && navigator.onLine && !!(await serverCaps()).stt;
    if (this.useWhisper) this.emit({ hint: this.t('Fast voice typing (Whisper) is on. You have up to 1 minute per answer. Ctrl+Enter finishes an answer.', 'तेज़ वॉइस टाइपिंग (व्हिस्पर) चालू है। हर उत्तर के लिए अधिकतम 1 मिनट है। उत्तर पूरा करने के लिए Ctrl+Enter दबाएँ।') });
    this.clock = setInterval(() => this.emit({ elapsed: (Date.now() - this.startedAt) / 1000 }), 1000);

    let planIdx = 0, main = 0, followUp = null, lastFU = false;
    while (this.running && main < this.total) {
      let q;
      if (followUp) { q = { ...followUp, member: this.turns.at(-1).memberId }; followUp = null; lastFU = true; }
      else {
        lastFU = false;
        if (main === 0 || !this.useAI) q = this.plan[planIdx++] || this.plan.at(-1);
        else {
          // AI writes the question; the plan still decides which member asks (keeps the board's rhythm)
          const planned = this.plan[planIdx++] || this.plan.at(-1);
          this.emit({ phase: 'thinking', speaker: planned.member, question: '…' });
          try {
            q = await aiNextQuestion({ ...this.p, room: this.room.id, board: this.room.board }, this.turns.map((t) => ({ member: t.member, question: t.question, answer: t.answer })), planned.member, this.total - main);
          } catch {
            this.useAI = false;
            this.emit({ hint: this.t('AI interviewer unreachable — switched to the built-in question bank.', 'एआई साक्षात्कारकर्ता उपलब्ध नहीं है — अंतर्निहित प्रश्न बैंक का उपयोग हो रहा है।') });
            q = planned;
          }
        }
        main++;
      }
      if (!this.running) break;
      const turn = await this.askAndListen(q, this.t(`${main} of ${this.total}${lastFU ? ' · follow-up' : ''}`, `${this.total} में से ${main}${lastFU ? ' · अनुपूरक प्रश्न' : ''}`));
      if (!turn) break;
      this.turns.push(turn);
      if (!turn.skipped && !this.useAI) followUp = maybeFollowUp(turn.answer, lastFU);
    }
    if (this.running) {
      const c = closingLine(this.p);
      const text = this.t(c.en, c.hi);
      const ch = this.memberInfo('chair');
      this.emit({ phase: 'speaking', speaker: 'chair', who: ch.label, question: text, live: { final: '', interim: '' } });
      await this.say(text, ch);
    }
    this.finish(); // also after "End interview": the answer in progress has been saved by now
  }

  async askAndListen(q, count) {
    const m = this.memberInfo(q.member);
    const text = this.t(q.en, q.hi);
    const who = m.label;
    this.emit({ phase: 'speaking', speaker: m.id, who, count, question: text, real: !!q.real, live: { final: '', interim: '' }, ansSecs: 0, newQuestion: Date.now(), mic: { cls: 'speaking', label: this.t('Board is speaking', 'बोर्ड बोल रहा है') } });
    const say = () => this.say(text, m);
    await say();
    if (!this.running) return null;
    this.emit({ phase: 'answering', speaker: null });
    const res = await this.capture(say);
    if (!res) return null;
    return {
      memberId: m.id, member: who, qid: q.id, cat: q.cat, question: text, real: !!q.real,
      answer: res.text, skipped: res.skipped, via: res.via,
      metrics: { ...turnMetrics(res.text, res.seconds, res.speakSeconds), latency: res.latency }, hasAudio: !!res.audio, at: Date.now(), _audio: res.audio,
      browserAnswer: res.browserText || '', sttSource: res.via === 'typed' ? 'typed' : res.stt,
    };
  }

  capture(repeatFn) {
    return new Promise(async (resolve) => {
      const p = this.p, t0 = Date.now();
      let finished = false, listening = false;
      // `typing` tells the room to show the keyboard (voice input isn't available right now).
      const MIC = {
        listening: ['Listening…', 'सुन रहे हैं…'],
        paused: ['Mic paused', 'माइक रुका हुआ है'],
        waiting: ['Waiting', 'प्रतीक्षा'],
        speaking: ['Board is speaking', 'बोर्ड बोल रहा है'],
        finishing: ['Writing out your answer…', 'आपका उत्तर लिखा जा रहा है…'],
        type:['Type your answer', 'अपना उत्तर टाइप करें', true],
        network: ['No internet for transcription — type instead', 'लिखित रूपांतरण के लिए इंटरनेट नहीं है — उत्तर टाइप करें', true],
        'offline-no-model': ['Offline — type your answer', 'ऑफ़लाइन — अपना उत्तर टाइप करें', true],
        denied: ['Microphone blocked — type your answer', 'माइक्रोफ़ोन अवरुद्ध है — अपना उत्तर टाइप करें', true],
        service: isBrave() || !sttSupported()
          ? ['Voice input doesn’t work in this browser — type your answer', 'इस ब्राउज़र में बोलकर उत्तर नहीं दिया जा सकता — उत्तर टाइप करें', true]
          : ['Voice input failed — press Speak to retry, or type', 'बोलकर उत्तर देना विफल रहा — फिर से "बोलें" दबाएँ, या टाइप करें', true],
        nomic: ['No microphone found — type your answer', 'माइक्रोफ़ोन नहीं मिला — अपना उत्तर टाइप करें', true],
      };
      const mic = (cls, key) => { const [en, hi, typing] = MIC[key] || MIC.paused; this.emit({ mic: { cls, label: this.t(en, hi), typing: !!typing } }); };
      const recNote = p.record ? this.t(' Your audio is still recorded.', ' आपकी आवाज़ फिर भी रिकॉर्ड हो रही है।') : '';
      // Brave (or a browser with no speech recognition at all) can never do voice input:
      // hide the Speak button for the rest of the interview and say why once.
      const voiceOff = () => {
        if (this.sttBlocked) return;
        this.sttBlocked = 'service';
        this.emit({
          voiceOff: true,
          hint: this.t(`${isBrave() ? 'Brave blocks the speech service that turns your voice into text' : 'This browser can’t turn your voice into text'}, so please type your answers.${recNote} To answer by voice, open this page in Microsoft Edge or Google Chrome.`,
            `${isBrave() ? 'Brave आवाज़ को लिखित रूप में बदलने वाली सेवा को रोकता है' : 'यह ब्राउज़र आवाज़ को लिखित रूप में नहीं बदल सकता'}, इसलिए कृपया उत्तर टाइप करें।${recNote} बोलकर उत्तर देने के लिए यह पेज Microsoft Edge या Google Chrome में खोलें।`),
        });
      };
      // Anything else may be fixable (a permission, a passing service error): explain it, show the
      // browser's own error code, and keep the Speak button so the candidate can try again.
      const explain = (kind, raw) => {
        const code = raw ? ` (${this.t('error', 'त्रुटि')}: ${raw})` : '';
        const hint = {
          denied: this.t('The microphone is blocked for this page. Click the lock icon at the left of the address bar, set Microphone to Allow, then press Speak.',
            'इस पेज के लिए माइक्रोफ़ोन अवरुद्ध है। पता-पट्टी के बाईं ओर ताले वाले चिह्न पर क्लिक करें, माइक्रोफ़ोन को "अनुमति दें" करें, फिर "बोलें" दबाएँ।'),
          nomic: this.t('No working microphone was found. Check that one is connected and not muted, then press Speak.',
            'कोई चालू माइक्रोफ़ोन नहीं मिला। देखें कि माइक्रोफ़ोन जुड़ा है और म्यूट नहीं है, फिर "बोलें" दबाएँ।'),
          service: this.t('The browser’s speech service didn’t respond. Press Speak to try again, or type your answer.',
            'ब्राउज़र की वाक्-सेवा ने जवाब नहीं दिया। फिर से कोशिश करने के लिए "बोलें" दबाएँ, या उत्तर टाइप करें।'),
        }[kind] || this.t('Voice input stopped. Press Speak to try again, or type your answer.', 'बोलकर उत्तर देना रुक गया। फिर से कोशिश करने के लिए "बोलें" दबाएँ, या उत्तर टाइप करें।');
        this.emit({ hint: hint + recNote + code });
      };
      // Whisper mode (fast, accurate; needs the server's Groq key): Whisper writes the answer and the
      // browser recogniser, where it works, only supplies the instant grey draft.
      let interim = '', wlFailed = false;
      const browserAll = () => [listener.finalText, interim].filter(Boolean).join(' ');
      const wl = this.useWhisper ? new WhisperLive({
        stream: this.recorder.stream, level: () => this.micLevel(), lang: p.lang === 'en' ? 'en' : 'hi',
        browserLen: () => browserAll().length, onUpdate: () => render(), onFail: () => whisperFailed(),
      }) : null;
      const whisperOn = () => !!wl && !wlFailed;
      const render = () => {
        if (!wl) return this.emit({ live: { final: listener.finalText, interim } });
        const c = wl.compose(browserAll());
        this.emit({ live: { final: c.final, interim: c.draft + (wl.pending ? ' …' : '') } });
      };
      const listener = new Listener({
        lang: answerLang(p.lang),
        onText: (fin, int) => { interim = int; render(); },
        onState: (s, msg, raw) => {
          if (whisperOn()) { if (s === 'error') this.draftOff = true; return; } // drafts only: Whisper carries on regardless
          if (s === 'listening') { listening = true; mic('listening', 'listening'); this.emit({ listening: true }); }
          if (s === 'idle') listening = false;
          if (s === 'error') {
            listening = false; this.emit({ listening: false });
            if (msg === 'service' && isBrave()) voiceOff();
            else explain(msg, raw);
            mic('idle', msg in MIC ? msg : 'paused');
          }
        },
      });
      const whisperFailed = () => {
        if (wlFailed) return;
        wlFailed = true; this.useWhisper = false;
        wl.gaveUp = true; wl.pause(); // what was already transcribed stays; the rest falls back to the browser's words
        this.emit({ hint: this.t('Fast transcription (Whisper) stopped responding — switched to the browser’s own voice typing.', 'तेज़ लिखित रूपांतरण (व्हिस्पर) ने जवाब देना बंद कर दिया — ब्राउज़र की अपनी वॉइस टाइपिंग पर बदल दिया गया है।') });
        if (listening && !listener.active) startMic();
      };
      const startMic = async () => {
        if (whisperOn()) {
          wl.start(); listening = true; mic('listening', 'listening'); this.emit({ listening: true });
          if (sttSupported() && !isBrave() && !this.draftOff) listener.start({ keep: true });
          return;
        }
        if (!sttSupported()) voiceOff();
        if (this.sttBlocked) { mic('idle', this.sttBlocked); return; }
        // keep: resuming after Pause adds to what was already said instead of starting over
        if (!(await listener.start({ keep: true }))) mic('idle', 'type');
      };
      const pauseMic = () => { wl?.pause(); listener.stop(); listening = false; this.emit({ listening: false }); mic('idle', 'paused'); };

      if (p.record) this.recorder.start();
      await startMic();

      const heardAt = () => Math.max(listener.lastHeard || 0, whisperOn() ? wl.lastVoiceAt : 0);
      const saidSomething = () => !!listener.finalText.trim() || (!!wl && wl.heardSomething);
      const tick = setInterval(() => {
        const typing = (this.getTyped() || '').trim();
        // One minute to answer by voice (three if typing); the countdown is shown in the room.
        const limit = (typing || this.sttBlocked ? TYPED_LIMIT_S : ANSWER_LIMIT_S) * 1000;
        const used = Date.now() - t0;
        this.emit({ ansSecs: used / 1000, ansLimit: limit / 1000 });
        if (used >= limit) return done(false);
        if (p.autoFinish && listening && heardAt() && !typing && saidSomething()
          && Date.now() - heardAt() > (Number(p.silence) || 10) * 1000) done(false);
      }, 250);

      // dropIfEmpty: ending the interview mid-question keeps a started answer but not an empty one.
      const done = async (skipped, { dropIfEmpty = false } = {}) => {
        if (finished) return; finished = true;
        clearInterval(tick);
        listening = false; this.emit({ listening: false });
        listener.stop();
        if (wl && wl.pieces.length + (wl.active ? 1 : 0)) { mic('speaking', 'finishing'); await wl.flush(5000); }
        const browserText = listener.finalText.trim();
        let s = browserText;
        if (wl) { const c = wl.compose(browserAll()); s = [c.final, c.draft].filter(Boolean).join(' ').trim() || browserText; }
        const typed = (this.getTyped() || '').trim();
        const audio = p.record ? await this.recorder.stop() : null;
        let text = skipped ? (typed || s || this.t("Sorry, I don't know.", 'क्षमा कीजिए, मुझे इसकी जानकारी नहीं है।')) : [s, typed].filter(Boolean).join(' ');
        mic('idle', 'waiting');
        this.ctl = null;
        if (dropIfEmpty && !text) return resolve(null);
        const first = (wl?.firstVoiceAt) || listener.firstHeard, last = Math.max(wl?.lastVoiceAt || 0, listener.lastHeard || 0);
        const speakSeconds = first && last ? (last - first) / 1000 + 1 : 0;
        const latency = first ? Math.round((first - t0) / 100) / 10 : null; // seconds before the first spoken word
        const usedWhisper = !!wl && wl.pieces.some((x) => !x.failed && x.text);
        resolve({ text, skipped: skipped || !text, seconds: (Date.now() - t0) / 1000, speakSeconds, latency, audio, browserText, stt: usedWhisper ? 'whisper' : 'browser',
          via: s && typed ? 'voice+typed' : s ? 'voice' : typed ? 'typed' : 'none' });
      };

      this.ctl = {
        finish: () => done(false),
        skip: () => done(true),
        endNow: () => done(false, { dropIfEmpty: true }),
        abort: () => { if (finished) return; finished = true; clearInterval(tick); wl?.abort(); listener.stop(); this.recorder.stop(); resolve(null); },
        toggleMic: () => (listening ? pauseMic() : startMic()),
        repeat: async () => {
          const was = listening; if (was) pauseMic();
          mic('speaking', 'speaking'); await repeatFn();
          if (was && !finished) startMic(); else mic('idle', 'waiting');
        },
      };
    });
  }

  finishAnswer() { this.ctl?.finish(); }
  skip() { this.ctl?.skip(); }
  toggleMic() { this.ctl?.toggleMic(); }
  repeat() { this.ctl?.repeat(); }

  // End the interview early. An answer in progress is kept (if anything was said or typed), then
  // the report is shown; start() calls finish() once the current step has wound down.
  stop() {
    if (this.finished) return;
    stopSpeaking();
    this.running = false;
    if (this.ctl) this.ctl.endNow();
    else this.finish();
  }

  finish() {
    if (this.finished) return; this.finished = true;
    this.running = false;
    clearInterval(this.clock);
    this.recorder.release();
    try { this.ac?.close(); } catch {}
    this.onDone?.(this);
  }
}
