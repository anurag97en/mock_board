import { useCallback, useEffect, useRef, useState } from 'react';
import Stage3D from './Stage3D.jsx';
import { InterviewEngine } from '../lib/engine.js';
import { ROOMS } from '../three/rooms.js';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function Room({ profile, aiOk, onDone, confirm, bank }) {
  const room = ROOMS[profile.room] || (profile.exam === 'BPSC' ? ROOMS.ganga : ROOMS.upsc);
  const hi = profile.lang === 'hi';
  const t = (en, h) => (hi ? h : en);
  const [st, setSt] = useState({ phase: 'thinking', question: '', live: { final: '', interim: '' }, mic: { cls: 'idle', label: t('Waiting', 'प्रतीक्षा') }, elapsed: 0, ansSecs: 0 });
  const [typed, setTyped] = useState('');
  const [showType, setShowType] = useState(false);
  const typedRef = useRef('');
  const engine = useRef(null);
  typedRef.current = typed;

  useEffect(() => {
    const e = new InterviewEngine(profile, {
      aiOk, bank, room,
      getTyped: () => typedRef.current,
      onUpdate: (patch) => { if (patch.newQuestion) setTyped(''); setSt((s) => ({ ...s, ...patch })); },
      onDone: (eng) => onDone(eng),
    });
    engine.current = e;
    e.start();
    return () => { if (e.running) { e.onDone = null; e.stop(); } };
  }, []);

  // End the interview at any point. What was already said for the current question is kept.
  const asking = useRef(false);
  const liveRef = useRef({ final: '', interim: '' });
  liveRef.current = st.live;
  const endInterview = async () => {
    const e = engine.current;
    if (!e || e.finished || asking.current) return;
    const anything = e.turns.length > 0 || !!(liveRef.current.final || liveRef.current.interim || typedRef.current).trim();
    asking.current = true;
    const ok = await confirm(anything
      ? t('End the interview now? Your answers so far, including the one in progress, will be kept and your report will open.', 'क्या साक्षात्कार अभी समाप्त करें? अब तक के आपके उत्तर, चल रहे उत्तर सहित, सहेजे जाएँगे और आपकी रिपोर्ट खुलेगी।')
      : t('End the interview now? You haven’t answered any question yet, so there will be no report.', 'क्या साक्षात्कार अभी समाप्त करें? आपने अभी तक किसी प्रश्न का उत्तर नहीं दिया है, इसलिए कोई रिपोर्ट नहीं बनेगी।'),
    { yes: t('End interview', 'समाप्त करें'), no: t('Continue', 'जारी रखें') });
    asking.current = false;
    if (ok) e.stop();
  };

  useEffect(() => {
    const k = (ev) => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); engine.current?.finishAnswer(); }
      if (ev.key === 'Escape' && !asking.current) { ev.preventDefault(); endInterview(); }
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);

  // Keep the newest words in view as the answer grows.
  const liveBox = useRef(null);
  useEffect(() => { const el = liveBox.current; if (el) el.scrollTop = el.scrollHeight; }, [st.live]);

  const micLevel = useCallback(() => engine.current?.micLevel() || 0, []);
  const answering = st.phase === 'answering';
  const typingFallback = st.micBlocked || st.voiceOff || !!st.mic.typing;
  const keyboard = showType || typingFallback;
  const limit = st.ansLimit || 60;
  const left = Math.max(0, Math.ceil(limit - (st.ansSecs || 0)));

  return (
    <div className="immersive">
      <Stage3D room={room} phase={st.phase} speaker={st.speaker} candidateSex={profile.avatar === 'f' ? 'f' : 'm'} lang={profile.lang} micLevel={micLevel} />

      <div className="hud-top">
        <span className="roomname">{hi ? room.name.hi : room.name.en}</span>
        <span className="pillbox">{st.count || '—'}</span>
        <span className="clock" aria-label={t('Elapsed', 'बीता समय')}>{fmt(st.elapsed)}</span>
        <button className="btn small hud-end" onClick={endInterview} title={t('End the interview now (Esc)', 'साक्षात्कार अभी समाप्त करें (Esc)')}>■ {t('End interview', 'साक्षात्कार समाप्त करें')}</button>
      </div>

      <div className="hud-bottom">
        <div className={'caption' + (answering ? ' dim' : '')} aria-live="polite">
          <b>{st.who || t('The board', 'बोर्ड')}{st.real ? <em title={t('Asked in a real 70th BPSC interview', '70वीं बीपीएससी के वास्तविक साक्षात्कार में पूछा गया')}>{t('asked at BPSC 70th', '70वीं बीपीएससी में पूछा गया')}</em> : null}</b>
          <p lang={hi ? 'hi' : 'en'}>{st.question || '…'}</p>
        </div>

        <div className={'answerbar' + (answering ? ' on' : '')}>
          <div className="answer-meta">
            <span className={'mic ' + st.mic.cls}><i />{st.mic.label}</span>
            {answering && (
              <span className={'countdown' + (left <= 10 ? ' low' : '')} role="timer" aria-label={t(`${left} seconds left to answer`, `उत्तर के लिए ${left} सेकंड शेष`)}>
                <span className="cd-bar"><i style={{ width: `${(left / limit) * 100}%` }} /></span>
                {fmt(left)} {t('left', 'शेष')}
              </span>
            )}
          </div>
          <p className="live" ref={liveBox}>
            {st.live.final}{st.live.interim && <span className="interim"> {st.live.interim}</span>}
            {!st.live.final && !st.live.interim && <span className="placeholder">{answering ? (st.listening ? t('The mic is already on — start speaking. Your words appear here.', 'माइक पहले से चालू है — बोलना शुरू कीजिए। आपके शब्द यहाँ दिखेंगे।') : t('Press Speak, or type your answer.', '"बोलें" दबाइए, या अपना उत्तर टाइप कीजिए।')) : ' '}</span>}
          </p>
          {keyboard && answering && (
            <textarea rows="2" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!answering} placeholder={t('Type your answer', 'अपना उत्तर टाइप करें')} aria-label={t('Typed answer', 'टाइप किया गया उत्तर')} />
          )}
          <div className="controls">
            <button className="btn ghost small" onClick={() => engine.current?.repeat()} disabled={!answering}>{t('Repeat', 'दोहराएँ')}</button>
            <button className="btn ghost small" onClick={() => engine.current?.skip()} disabled={!answering}>{t("I don't know", 'मुझे नहीं पता')}</button>
            {!typingFallback && <button className="btn ghost small" onClick={() => setShowType((v) => !v)} disabled={!answering}>{showType ? t('Hide keyboard', 'कीबोर्ड छिपाएँ') : t('Type', 'टाइप करें')}</button>}
            <span className="grow" />
            {!st.voiceOff && <button className={'btn ghost mic-btn' + (st.listening ? ' live' : '')} onClick={() => engine.current?.toggleMic()} disabled={!answering} title={st.listening ? t('The mic is on — just speak. Click to pause it.', 'माइक चालू है — बस बोलिए। रोकने के लिए क्लिक करें।') : t('Turn the mic on', 'माइक चालू करें')}>{st.listening ? t('● Mic on — Pause', '● माइक चालू — रोकें') : t('🎤 Speak', '🎤 बोलें')}</button>}
            <button className="btn primary" id="btnDone" onClick={() => engine.current?.finishAnswer()} disabled={!answering}>{t('Finish answer', 'उत्तर पूरा')}</button>
          </div>
          {st.hint && <p className="hint">{st.hint}</p>}
        </div>
      </div>
    </div>
  );
}
