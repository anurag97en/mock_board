import { useEffect, useState } from 'react';
import Stage3D from './Stage3D.jsx';
import { ROOMS, roomsForExam } from '../three/rooms.js';
import { ttsSupported, sttSupported, isBrave, voicesFor, voiceQuality, localSttStatus, installLocalStt, answerLang, questionLang, langCode } from '../lib/speech.js';
import { loadProfile } from '../lib/sessions.js';
import { serverCaps } from '../lib/remote.js';
import { whisperSupported } from '../lib/whisperLive.js';

const STATES = ['Bihar', 'Uttar Pradesh', 'Jharkhand', 'Madhya Pradesh', 'Rajasthan', 'Delhi', 'Maharashtra', 'West Bengal', 'Odisha', 'Haryana', 'Uttarakhand', 'Chhattisgarh', 'Punjab', 'Gujarat', 'Karnataka', 'Tamil Nadu', 'Kerala', 'Andhra Pradesh', 'Telangana', 'Assam'];
const SERVICES = ['Indian Administrative Service', 'Indian Police Service', 'Indian Foreign Service', 'Indian Revenue Service', 'Bihar Administrative Service', 'Bihar Police Service', 'Other'];

const DEFAULTS = {
  name: '', exam: 'UPSC', lang: 'en', duration: '20', state: '', district: '', graduation: '', optional: '',
  work: '', hobby: '', service: '', notes: '', room: 'upsc', avatar: 'm', useAI: true, autoFinish: true, silence: '10', record: true,
};

// prefill: values from the signed-in account (used when this browser has no saved form yet).
// offlineNoAccount: accounts are on but nobody is signed in (offline), so nothing will be uploaded.
export default function Setup({ online, aiOk, onStart, prefill = {}, offlineNoAccount = false }) {
  const [f, setF] = useState(() => {
    const s = { ...DEFAULTS, ...(loadProfile() || {}) };
    if (!s.name && prefill.name) s.name = prefill.name;
    if (!['6', '10', '15'].includes(String(s.silence))) s.silence = DEFAULTS.silence; // older saved choices
    return s;
  });
  const [checks, setChecks] = useState([]);
  const [packState, setPackState] = useState('hidden'); // hidden | offer | busy | done | fail
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  useEffect(() => {
    let alive = true;
    const run = async () => {
      const qCode = langCode(questionLang(f.lang)), aCode = answerLang(f.lang);
      const rows = [];
      const brave = isBrave();
      // Whisper (via the app's server and a Groq key) transcribes fast and accurately, in any browser.
      const whisper = online && whisperSupported() && !!(await serverCaps()).stt;
      if (whisper) rows.push(['ok', 'Fast, accurate voice typing is on (Whisper). Your words appear a moment after each pause.']);
      if (brave) rows.push(['warn', whisper
        ? 'You’re using Brave. Voice typing works through Whisper, but Brave only has robotic-sounding voices for the board. For natural voices, open this page in Microsoft Edge.'
        : `You’re using Brave. Brave blocks the speech service that turns spoken answers into text, so you would have to type your answers, and it has only robotic-sounding voices. For voice answers and natural voices, open ${location.origin} in Microsoft Edge, or turn on Whisper voice typing (see README).`]);
      const tv = voicesFor(qCode);
      if (!ttsSupported()) rows.push(['warn', 'This browser cannot speak questions aloud — they will be shown on screen.']);
      else if (!tv.length) rows.push(['warn', `No ${qCode === 'hi-IN' ? 'Hindi' : 'Indian English'} voice on this device; a default voice will be used. You can add one in your system's text-to-speech settings.`]);
      else {
        rows.push(['ok', `Board voice: ${tv[0].name}${tv[0].localService ? ' — works offline' : ' — needs internet'}`]);
        if (voiceQuality(tv[0]) < 2 && !brave) rows.push(['warn', `Only basic, robotic-sounding ${qCode === 'hi-IN' ? 'Hindi' : 'English'} voices are available in this browser. For natural voices, open this page in Microsoft Edge (best for Hindi) or Google Chrome.`]);
      }
      let pack = 'hidden';
      if (whisper) { /* covered above */ }
      else if (!sttSupported()) rows.push(['warn', 'Speech-to-text isn’t available in this browser. Use Chrome or Edge to answer by voice, or type your answers.']);
      else if (!brave) {
        const st = await localSttStatus(aCode);
        if (online) {
          rows.push(['ok', `Spoken answers will be transcribed by the browser (${aCode === 'hi-IN' ? 'Hindi / Hinglish' : 'English'}). For faster, more accurate voice typing, turn on Whisper — see README.`]);
          if (st === 'available') rows.push(['ok', 'Offline speech pack installed.']);
          else if (st === 'downloadable') { rows.push(['warn', 'For transcription without internet, download the offline speech pack once.']); pack = 'offer'; }
          else rows.push(['warn', 'Offline transcription isn’t supported in this browser version; offline you can type (audio is still recorded).']);
        } else rows.push(st === 'available' ? ['ok', 'Offline: using on-device speech recognition.'] : ['warn', 'Offline: type your answers — audio is still recorded.']);
      }
      if (alive) { setChecks(rows); setPackState((s) => (s === 'done' || s === 'busy' ? s : pack)); }
    };
    run();
    window.speechSynthesis?.addEventListener?.('voiceschanged', run);
    return () => { alive = false; window.speechSynthesis?.removeEventListener?.('voiceschanged', run); };
  }, [f.lang, online]);

  const room = ROOMS[f.room]?.exam === f.exam ? ROOMS[f.room] : roomsForExam(f.exam)[0];
  const submit = (e) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    onStart({ ...f, room: room.id, name: f.name.trim() });
  };

  const getPack = async () => {
    setPackState('busy');
    setPackState((await installLocalStt(['en-IN', 'hi-IN'])) ? 'done' : 'fail');
  };

  const field = (k, label, props = {}) => (
    <label className="field">
      <span>{label}</span>
      <input id={'f-' + k} value={f[k]} onChange={set(k)} {...props} />
    </label>
  );

  return (
    <>
      <section className="hero3d">
        <Stage3D room={room} preview candidateSex={f.avatar} lang={f.lang} />
        <div className="hero-copy">
          <h1>{f.lang === 'hi' ? 'साक्षात्कार कक्ष में आपका स्वागत है' : 'Step into the board room'}</h1>
          <p>{f.lang === 'hi' ? room.name.hi : room.name.en} · {room.members.length} {f.lang === 'hi' ? 'सदस्य' : 'on the board'}. The camera follows whoever is speaking — the member asking, then you.</p>
        </div>
      </section>

      <section className="band">
        <form className="setup" onSubmit={submit}>
          <h2>Your brief details</h2>
          <p className="sub">Like a short DAF. Only name is required — the more you fill, the more personal the questions.</p>

          {field('name', 'Full name *', { required: true, placeholder: 'Anjali Kumari', autoComplete: 'name' })}
          <div className="pair">
            <label className="field"><span>Exam</span>
              <select id="f-exam" value={f.exam} onChange={(e) => setF((s) => ({ ...s, exam: e.target.value, room: roomsForExam(e.target.value)[0].id, state: e.target.value === 'BPSC' && !s.state ? 'Bihar' : s.state }))}>
                <option value="UPSC">UPSC Civil Services</option>
                <option value="BPSC">BPSC Combined Competitive</option>
              </select>
            </label>
            <label className="field"><span>Duration</span>
              <select id="f-duration" value={f.duration} onChange={set('duration')}>
                <option value="10">Quick · 6 questions</option>
                <option value="20">Standard · 12 questions</option>
                <option value="30">Full · 18 questions</option>
              </select>
            </label>
          </div>

          <fieldset className="langs">
            <legend>Interview language</legend>
            {[['en', 'English'], ['hi', 'हिंदी'], ['mixed', 'Mixed']].map(([v, l]) => (
              <label key={v} className={'seg' + (f.lang === v ? ' on' : '')}>
                <input type="radio" name="lang" value={v} checked={f.lang === v} onChange={set('lang')} />{l}
              </label>
            ))}
            <small>{f.lang === 'mixed' ? 'Questions in English; answer in Hindi or Hinglish.' : f.lang === 'hi' ? 'प्रश्न हिंदी में; उत्तर हिंदी में दें।' : 'Questions and answers in English.'}</small>
          </fieldset>

          <fieldset className="rooms">
            <legend>Choose your board room</legend>
            <div className="roomgrid">
              {roomsForExam(f.exam).map((r) => (
                <label key={r.id} className={'roomcard' + (room.id === r.id ? ' on' : '')} style={{ '--rc': r.carpet, '--rw': r.wall }}>
                  <input type="radio" name="room" value={r.id} checked={room.id === r.id} onChange={() => setF((s) => ({ ...s, room: r.id }))} />
                  <span className="swatch" aria-hidden="true" />
                  <b>{r.name.en} <span lang="hi">{r.name.hi}</span></b>
                  <small>{r.blurb}</small>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="langs">
            <legend>Your avatar in the room</legend>
            {[['m', 'Man'], ['f', 'Woman']].map(([v, l]) => (
              <label key={v} className={'seg' + (f.avatar === v ? ' on' : '')}>
                <input type="radio" name="avatar" value={v} checked={f.avatar === v} onChange={set('avatar')} />{l}
              </label>
            ))}
          </fieldset>

          <div className="pair">
            {field('state', 'Home state', { placeholder: 'Bihar', list: 'states' })}
            {field('district', 'Home district', { placeholder: 'Gaya' })}
          </div>
          <datalist id="states">{STATES.map((s) => <option key={s}>{s}</option>)}</datalist>
          <div className="pair">
            {field('graduation', 'Graduation subject', { placeholder: 'B.Tech Civil Engineering' })}
            {field('optional', 'Optional subject', { placeholder: 'Geography' })}
          </div>
          <div className="pair">
            {field('work', 'Work experience', { placeholder: 'a software engineer at TCS' })}
            {field('hobby', 'Hobbies', { placeholder: 'chess, Hindi poetry' })}
          </div>
          <label className="field"><span>First service preference</span>
            <select id="f-service" value={f.service} onChange={set('service')}>
              <option value="">Select</option>
              {SERVICES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="field"><span>Anything else the board should know?</span>
            <textarea id="f-notes" rows="2" value={f.notes} onChange={set('notes')} placeholder="NCC C-certificate; volunteered in flood relief; first-generation learner" />
          </label>

          <div className="opts">
            <label className="check"><input type="checkbox" checked={f.useAI} onChange={set('useAI')} />
              <span>AI interviewer when online <em>{!online ? 'offline — question bank' : aiOk ? 'available' : 'not set up — question bank'}</em></span></label>
            <label className="check"><input type="checkbox" checked={f.autoFinish} onChange={set('autoFinish')} />
              <span>Finish my answer after
                <select value={f.silence} onChange={set('silence')} aria-label="Silence seconds">{['6', '10', '15'].map((v) => <option key={v}>{v}</option>)}</select>
                seconds of silence <em>(each answer has up to 1 minute)</em></span></label>
            <label className="check"><input type="checkbox" checked={f.record} onChange={set('record')} />
              <span>Record my audio for playback</span></label>
          </div>

          <ul className="checks">
            {offlineNoAccount && <li className="warn">You’re offline and not signed in, so this interview will be kept only in this browser.</li>}
            {checks.map(([c, t], i) => <li key={i} className={c}>{t}</li>)}
          </ul>

          <div className="row-end">
            {packState !== 'hidden' && (
              <button type="button" className="btn ghost" onClick={getPack} disabled={packState === 'busy' || packState === 'done'}>
                {{ offer: 'Download offline speech pack', busy: 'Downloading…', done: 'Offline pack ready', fail: 'Download failed — retry' }[packState]}
              </button>
            )}
            <button type="submit" className="btn primary" id="btnStart">Enter the interview room</button>
          </div>
        </form>
      </section>
    </>
  );
}
