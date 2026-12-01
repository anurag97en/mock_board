// Fast, accurate voice-to-text while the candidate is still speaking.
// The microphone audio is cut into pieces at natural pauses; each piece goes to Whisper (Groq,
// through our own /api/transcribe) as soon as it ends, so text appears a moment after each pause.
// Whisper is far more accurate than the browser's recogniser for Indian English, Hindi and Hinglish,
// and it works in browsers whose own speech service is blocked (Brave).
// If the browser's recogniser also runs, its instant words are shown as a grey draft until
// Whisper's text for that stretch arrives.
import { transcribeAudio } from './remote.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || '';

// Cutting rules. Groq's free tier allows about 20 transcriptions a minute, so pieces are at least
// a few seconds long; a pause of 0.6 s after that ends the piece.
const MIN_PIECE_MS = 3000, MIN_VOICE_MS = 1200, PAUSE_MS = 600, SOFT_MAX_MS = 14000, HARD_MAX_MS = 25000;

export const whisperSupported = () => typeof window !== 'undefined' && !!window.MediaRecorder && !!MIME();

export class WhisperLive {
  // stream: the mic MediaStream · level(): loudness 0..1 · lang: 'en' | 'hi'
  // browserLen(): length of the browser recogniser's final text (to line up drafts with pieces)
  constructor({ stream, level, lang, browserLen = () => 0, onUpdate, onFail }) {
    Object.assign(this, { stream, level, lang, browserLen, onUpdate, onFail });
    this.pieces = []; // { seq, from, to, text, pending, failed }
    this.active = false;
    this.firstVoiceAt = 0; this.lastVoiceAt = 0;
    this.floor = 0.01; this.fails = 0;
  }

  get pending() { return this.pieces.some((p) => p.pending); }
  get heardSomething() { return this.pieces.length > 0 || this.segVoice > 300; }

  start() {
    if (this.active) return;
    this.active = true; this.lastTick = 0;
    this._newSegment();
    this.timer = setInterval(() => this._tick(), 50);
  }

  // Mic off (Pause): the piece in progress is sent.
  pause() {
    if (!this.active) return;
    this.active = false; clearInterval(this.timer);
    this._cut();
  }

  // End of the answer: send the last piece and wait (briefly) for every transcript.
  async flush(timeoutMs = 6000) {
    this.pause();
    const until = Date.now() + timeoutMs;
    while (this.pending && Date.now() < until) await sleep(80);
  }

  abort() {
    this.active = false; clearInterval(this.timer);
    if (this.mr && this.mr.state !== 'inactive') { this.mr.onstop = null; try { this.mr.stop(); } catch {} }
  }

  // { final, draft }: final = Whisper text in order up to the first piece still waiting;
  // draft = everything after it (browser words for pieces still being transcribed + the piece in progress).
  // browserText is all the browser has heard in this answer, finished and unfinished words together
  // (Edge often keeps one long unfinished phrase), so pieces are lined up by its length.
  compose(browserText = '') {
    const final = [], draft = [];
    let waiting = false, end = 0;
    for (const p of this.pieces) {
      const fallback = browserText.slice(p.from, p.to).trim();
      const text = p.pending || p.failed ? fallback : p.text;
      if (p.pending) waiting = true;
      (waiting ? draft : final).push(text);
      end = Math.max(end, p.to);
    }
    // Browser words after the last piece: the piece being spoken now; after Whisper has given up,
    // whatever the browser hears from then on; if no piece was ever made, all of it. (After a plain
    // pause they'd only repeat, a little late, what the last piece already holds, so they're left out.)
    if (this.active) draft.push(browserText.slice(this.segFrom).trim());
    else if (this.gaveUp || !this.pieces.length) draft.push(browserText.slice(end).trim());
    return { final: final.filter(Boolean).join(' '), draft: draft.filter(Boolean).join(' ') };
  }

  _newSegment() {
    const mime = MIME();
    let mr;
    try { mr = new MediaRecorder(this.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 }); }
    catch (e) { this.active = false; clearInterval(this.timer); this.onFail?.(e); return; }
    mr._chunks = [];
    mr.ondataavailable = (e) => e.data.size && mr._chunks.push(e.data);
    this.mr = mr;
    this.segStart = Date.now(); this.segVoice = 0; this.segLastVoice = 0;
    // A stretch too short to send leaves its browser words to the next piece.
    this.segFrom = this.carryFrom ?? this.browserLen(); this.carryFrom = null;
    mr.start();
  }

  _tick() {
    const now = Date.now(), dt = this.lastTick ? now - this.lastTick : 50;
    this.lastTick = now;
    const lv = this.level() || 0;
    // Noise floor: drops quickly to quiet levels, rises slowly, so steady background noise isn't speech.
    this.floor = lv < this.floor ? this.floor * 0.8 + lv * 0.2 : this.floor * 0.998 + lv * 0.002;
    if (lv > Math.max(0.012, this.floor * 2.5)) {
      this.segVoice += dt; this.segLastVoice = now; this.lastVoiceAt = now;
      if (!this.firstVoiceAt) this.firstVoiceAt = now;
    }
    const len = now - this.segStart, quiet = this.segLastVoice ? now - this.segLastVoice : len;
    const atPause = this.segVoice > MIN_VOICE_MS && len > MIN_PIECE_MS && quiet > PAUSE_MS;
    const tooLong = (len > SOFT_MAX_MS && quiet > 150) || len > HARD_MAX_MS;
    const silentPiece = !this.segVoice && len > 10000; // nothing said: start a fresh piece
    if (atPause || tooLong || silentPiece) { this._cut(); this.onUpdate?.(); }
  }

  _cut() {
    const mr = this.mr;
    if (!mr) return;
    const seconds = (Date.now() - this.segStart) / 1000;
    const piece = this.segVoice >= 300 ? { seq: this.pieces.length, from: this.segFrom, to: this.browserLen(), text: '', pending: true, failed: false } : null;
    if (piece) this.pieces.push(piece); else this.carryFrom = this.segFrom;
    mr.onstop = () => { if (piece) this._send(piece, new Blob(mr._chunks, { type: mr.mimeType || 'audio/webm' }), seconds); };
    try { mr.stop(); } catch { if (piece) { piece.pending = false; piece.failed = true; } }
    this.mr = null;
    if (this.active) this._newSegment();
  }

  async _send(piece, blob, seconds, attempt = 0) {
    try {
      const prev = this.pieces.filter((p) => p.seq < piece.seq && !p.pending && p.text).map((p) => p.text).join(' ').slice(-160);
      const r = await transcribeAudio(blob, this.lang, seconds, prev, 20000);
      piece.text = String(r.text || '').trim();
      piece.pending = false; this.fails = 0;
    } catch (e) {
      if (e.status === 429 && attempt < 2) { await sleep(2500 * (attempt + 1)); return this._send(piece, blob, seconds, attempt + 1); }
      piece.pending = false; piece.failed = true;
      if (++this.fails >= 2) this.onFail?.(e);
    }
    this.onUpdate?.();
  }
}
