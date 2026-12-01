import { useEffect, useMemo, useState } from 'react';
import { getAudio } from '../lib/store.js';
import { aiEvaluate } from '../lib/interviewer.js';
import { updateSession, transcriptText, loadSessions } from '../lib/sessions.js';
import { analyzeSession, mergeAI, CAT_LABEL } from '../lib/report/analyze.js';
import { ROOMS } from '../three/rooms.js';

const tone = (v) => (v == null ? 'na' : v >= 7.5 ? 'good' : v >= 5 ? 'mid' : 'low');
const CHECKS = [['stance', 'View'], ['reasons', 'Reason'], ['example', 'Example'], ['balance', 'Balance'], ['wayForward', 'Way forward']];

function Gauge({ marks, overall }) {
  const pct = marks.value / marks.max, lo = marks.low / marks.max, hi = marks.high / marks.max;
  const arc = (a) => { const t = Math.PI * (1 - a); return [100 + 80 * Math.cos(t), 100 - 80 * Math.sin(t)]; };
  const path = (a, b) => { const [x1, y1] = arc(a), [x2, y2] = arc(b); return `M${x1} ${y1} A80 80 0 0 1 ${x2} ${y2}`; };
  return (
    <svg viewBox="0 0 200 118" className="gauge" role="img" aria-label={`Indicative ${marks.value} of ${marks.max}`}>
      <path d={path(0, 1)} className="g-track" />
      <path d={path(lo, hi)} className="g-range" />
      <path d={path(0, pct)} className="g-fill" />
      <text x="100" y="86" className="g-num">{marks.value}</text>
      <text x="100" y="108" className="g-max">of {marks.max} · {overall}/10</text>
    </svg>
  );
}

function Bar({ label, v, note, evidence }) {
  return (
    <div className={'qbar ' + tone(v)}>
      <div className="qbar-head"><span>{label}</span><b>{v ?? '—'}</b></div>
      <div className="track"><i style={{ width: (v ?? 0) * 10 + '%' }} /></div>
      {(evidence || note) && <small>{evidence ? `“${String(evidence).replace(/^["“”'\s]+|["“”'\s]+$/g, '')}”` : note}</small>}
    </div>
  );
}

function Trend({ points }) {
  if (points.length < 2) return null;
  const W = 300, H = 70, max = 10;
  const xy = points.map((p, i) => [12 + (i * (W - 24)) / (points.length - 1), H - 10 - (p.overall / max) * (H - 20)]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend" role="img" aria-label="Your last sessions">
      <polyline points={xy.map((p) => p.join(',')).join(' ')} />
      {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 5 : 3} />)}
      <text x={xy.at(-1)[0] - 6} y={xy.at(-1)[1] - 9} textAnchor="end">{points.at(-1).overall}</text>
    </svg>
  );
}

export default function Report({ session, audio: initialAudio = {}, online, onNew, onRetry }) {
  const [s, setS] = useState(session);
  const [audio, setAudio] = useState(initialAudio);
  const [aiState, setAiState] = useState({ busy: false, msg: '' });
  const [open, setOpen] = useState(() => new Set());
  const [openedDefault, setOpenedDefault] = useState(false);
  const [copied, setCopied] = useState('');
  const p = s.profile;
  const room = ROOMS[p.room] || (p.exam === 'BPSC' ? ROOMS.ganga : ROOMS.upsc);
  const r = useMemo(() => mergeAI(analyzeSession(s, loadSessions()), s.ai), [s]);
  const st = r.delivery;
  useEffect(() => { if (!openedDefault) { setOpen(new Set(r.retry.slice(0, 2))); setOpenedDefault(true); } }, [r]);
  const mins = Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000));

  useEffect(() => {
    let alive = true;
    (async () => {
      const out = { ...initialAudio };
      for (const [i, t] of s.turns.entries()) {
        if (!t.hasAudio || out[i]) continue;
        const blob = await getAudio(`${s.id}:${i}`).catch(() => null);
        if (blob) out[i] = URL.createObjectURL(blob);
      }
      if (alive) setAudio(out);
    })();
    return () => { alive = false; };
  }, [s.id]);

  const getAI = async () => {
    if (!online) { setAiState({ busy: false, msg: 'You are offline. Open this report from Past sessions when you are back online.' }); return; }
    setAiState({ busy: true, msg: 'The board is deliberating — this takes about 20 seconds…' });
    try {
      const ai = await aiEvaluate(p, s.turns, { avgSec: st.avgSec, avgWpm: st.avgWpm, fillerPer100: st.fillerPer100, latencyAvg: st.latencyAvg, skipped: st.skipped });
      if (!ai || ai.error) throw new Error(ai?.error || 'no reply');
      const next = { ...s, ai }; setS(next); updateSession(next);
      setAiState({ busy: false, msg: '' });
    } catch (e) {
      setAiState({ busy: false, msg: `The AI assessment isn’t available here (${e.message || 'error'}). It works on the deployed site once GROQ_API_KEY is set.` });
    }
  };
  const toggle = (n) => setOpen((o) => { const x = new Set(o); x.has(n) ? x.delete(n) : x.add(n); return x; });
  const summaryText = () => [
    `${p.exam} mock interview — ${room.name.en} — ${new Date(s.startedAt).toLocaleDateString()}`,
    `${r.verdict}. Indicative ${r.marks.value}/${r.maxMarks} (range ${r.marks.low}–${r.marks.high}), overall ${r.overall}/10.`,
    '', 'Qualities:', ...r.qualities.map((q) => `- ${q.label}: ${q.score ?? '—'}/10`),
    '', 'Priorities:', ...r.priorities.map((x, i) => `${i + 1}. ${x.title} — ${x.drill}`),
  ].join('\n');
  const copy = async () => {
    try { await navigator.clipboard.writeText(summaryText() + '\n\n' + transcriptText(s)); setCopied('Copied'); } catch { setCopied('Copy blocked'); }
    setTimeout(() => setCopied(''), 2000);
  };
  const download = () => {
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([summaryText() + '\n\n' + transcriptText(s)], { type: 'text/plain;charset=utf-8' })),
      download: `mock-interview-report-${new Date(s.startedAt).toISOString().slice(0, 10)}.txt`,
    });
    a.click();
  };
  const maxSec = Math.max(120, ...r.perQ.map((q) => q.metrics?.speakSeconds || q.metrics?.seconds || 0));

  return (
    <div className="rep">
      <header className="rep-hero">
        <div className="rep-hero-in">
          <div className="rep-title">
            <span className="eyebrow">{room.name.en} · {new Date(s.startedAt).toLocaleString()} · {mins} min · {r.perQ.length} questions</span>
            <h1>{r.verdict}</h1>
            <p>{s.ai?.summary || `${p.name}, this report reads your answers for structure, specifics and judgement, and your delivery for time, pace and composure. Marks are indicative.`}</p>
            <span className={'src ' + (s.ai ? 'ai' : 'dev')}>{s.ai ? 'Includes AI board assessment' : 'Measured on your device'}</span>
          </div>
          <div className="rep-gauge">
            <Gauge marks={r.marks} overall={r.overall} />
            <div className="kpis">
              <div><b>{st.answered}</b><span>answered</span></div>
              <div><b>{st.avgSec}s</b><span>avg answer</span></div>
              {st.latencyAvg != null ? <div><b>{st.latencyAvg}s</b><span>to start</span></div> : <div><b>{st.skipped}</b><span>don’t know</span></div>}
            </div>
          </div>
        </div>
        <nav className="rep-nav no-print">
          {[['qualities', 'Qualities'], ['questions', 'Questions'], ['delivery', 'Delivery'], ['topics', 'Topics'], ['plan', 'Practice plan']].map(([id, l]) => <a key={id} href={'#' + id}>{l}</a>)}
          <span className="grow" />
          <button className="btn small ghost" onClick={copy}>{copied || 'Copy'}</button>
          <button className="btn small ghost" onClick={download}>.txt</button>
          <button className="btn small ghost" onClick={() => { try { print(); } catch {} }}>Print / PDF</button>
        </nav>
      </header>

      <section className="rep-sec" id="qualities">
        <div className="sec-head">
          <h2>The seven qualities the board looks for</h2>
          <p>{s.ai ? 'Scored by the AI board from your answers, with the evidence it used.' : 'Estimated from your answers’ structure and delivery. Get the AI assessment for a judgement on content.'}</p>
        </div>
        <div className="qgrid">
          {r.qualities.map((q) => <Bar key={q.key} label={q.label} v={q.score} evidence={q.evidence} />)}
        </div>
        <div className="aibox">
          {s.ai ? (
            <div className="cols2">
              <div><h3>Strengths</h3><ul>{(s.ai.strengths || []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>
              <div><h3>To improve</h3><ul>{(s.ai.improvements || []).map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            </div>
          ) : (
            <div className="ai-cta">
              <div><b>Get the board’s assessment</b><p>The AI reads every answer, checks facts, scores the seven qualities with evidence, and writes a better-answer outline for each question.</p></div>
              <button className="btn primary no-print" onClick={getAI} disabled={aiState.busy}>{aiState.busy ? 'Assessing…' : 'Assess with AI'}</button>
            </div>
          )}
          {aiState.msg && <p className="fine">{aiState.msg}</p>}
        </div>
      </section>

      <section className="rep-sec" id="questions">
        <div className="sec-head"><h2>Question by question</h2><p>Weakest answers first in the practice plan below. Tap an answer for the full feedback.</p></div>
        <ol className="qcards">
          {r.perQ.map((q, i) => {
            const expanded = open.has(q.n);
            return (
              <li key={i} className={'qcard ' + tone(q.score) + (expanded ? ' open' : '')}>
                <button className="qc-head" onClick={() => toggle(q.n)} aria-expanded={expanded}>
                  <span className="qc-score">{q.score}</span>
                  <span className="qc-q"><small>Q{q.n} · {q.member}{q.real ? ' · asked at BPSC 70th' : ''} · {CAT_LABEL[q.cat] || q.cat}</small>{q.question}</span>
                </button>
                <div className="qc-body">
                  <p className={'qc-a' + (q.skipped ? ' skipped' : '')}>{q.answer || '(no answer captured)'}</p>
                  <div className="qc-meta">
                    <span>{q.via === 'typed' ? 'typed' : `${q.metrics?.speakSeconds || q.metrics?.seconds}s`}</span>
                    <span>{q.words} words</span>
                    {q.metrics?.wpm > 0 && q.via !== 'typed' && <span>{q.metrics.wpm} wpm</span>}
                    {q.metrics?.latency != null && <span>started after {q.metrics.latency}s</span>}
                    {q.metrics?.fillers > 0 && <span>{q.metrics.fillers} fillers</span>}
                    {q.sttSource === 'whisper' && <span>Whisper transcript</span>}
                    {audio[i] && <audio controls preload="none" src={audio[i]} />}
                  </div>
                  {!q.skipped && !q.intro && (
                    <ul className="checks-row" aria-label="Structure">
                      {CHECKS.map(([k, l]) => <li key={k} className={q.signals[k] || (k === 'example' && q.signals.specifics) ? 'yes' : 'no'}>{l}</li>)}
                    </ul>
                  )}
                  {q.notes.length > 0 && <ul className="notes">{q.notes.map((n, j) => <li key={j} className={n.good ? 'good' : 'fix'}>{n.text}</li>)}</ul>}
                  {q.ai && (
                    <div className="qc-ai">
                      {q.ai.whatWorked && <p><b>What worked:</b> {q.ai.whatWorked}</p>}
                      {q.ai.missed?.length > 0 && <p><b>Missed:</b> {q.ai.missed.join('; ')}</p>}
                      {q.ai.betterAnswer?.length > 0 && <><b>A stronger answer would cover</b><ul>{q.ai.betterAnswer.map((x, j) => <li key={j}>{x}</li>)}</ul></>}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="rep-sec" id="delivery">
        <div className="sec-head"><h2>Delivery</h2><p>The shaded band is the 30–90 second sweet spot.</p></div>
        <div className="deliv">
          <div className="dchart" role="img" aria-label="Answer length per question">
            {r.perQ.map((q) => {
              const sec = q.via === 'typed' ? Math.round(q.words / 2.2) : (q.metrics?.speakSeconds || q.metrics?.seconds || 0);
              return (
                <div key={q.n} className="drow">
                  <span className="dl">Q{q.n}</span>
                  <div className="dtrack"><span className="band" style={{ left: (30 / maxSec) * 100 + '%', width: (60 / maxSec) * 100 + '%' }} /><i className={tone(q.score)} style={{ width: Math.min(100, (sec / maxSec) * 100) + '%' }} /></div>
                  <span className="dv">{q.skipped ? '—' : sec + 's'}</span>
                </div>
              );
            })}
          </div>
          <div className="dstats">
            <Bar label="Brevity" v={st.scores.brevity} note={`about ${st.avgSec}s per answer`} />
            <Bar label="Pace" v={st.scores.pace} note={st.avgWpm && st.scores.pace != null ? `${st.avgWpm} words a minute` : 'needs spoken answers'} />
            <Bar label="Fluency" v={st.scores.fluency} note={st.topFillers.length ? st.topFillers.map(([w, n]) => `${w} ×${n}`).join(' · ') : 'no fillers detected'} />
            <Bar label="Composure" v={st.scores.composure} note={`${st.skipped} “don’t know”${st.latencyAvg != null ? ` · started after ${st.latencyAvg}s on average` : ''}`} />
            <p className="fine">Language of your answers: about {st.hindiShare}% Hindi. {st.totalWords} words spoken in total.</p>
          </div>
        </div>
      </section>

      <section className="rep-sec" id="topics">
        <div className="sec-head"><h2>By topic</h2><p>Average answer score for each area the board covered.</p></div>
        <div className="topics">
          {r.topics.map((t) => <Bar key={t.cat} label={`${t.label} (${t.n})`} v={t.avg} />)}
        </div>
      </section>

      <section className="rep-sec" id="plan">
        <div className="sec-head"><h2>Your practice plan</h2><p>The three changes that would lift your marks most, from this interview.</p></div>
        <ol className="plan">
          {r.priorities.map((x, i) => (
            <li key={i}><b>{x.title}</b><p className="why">{x.why}</p><p>{x.drill}</p></li>
          ))}
          {(s.ai?.practicePlan || []).slice(0, 2).map((x, i) => (
            <li key={'ai' + i} className="aiplan"><b>{x.focus}</b><p>{x.drill}</p></li>
          ))}
        </ol>
        <div className="retry no-print">
          <div>
            <b>Face your weakest questions again</b>
            <p>{r.retry.map((n) => `Q${n}`).join(', ')} — same board room, asked fresh.</p>
          </div>
          <button className="btn primary" onClick={() => onRetry?.(r.retry.map((n) => s.turns[n - 1]).filter(Boolean))}>Retry in the board room</button>
        </div>
        {r.trend.length > 1 && (
          <div className="progress"><b>Your progress</b><Trend points={r.trend} /><small>Overall score across your last {r.trend.length} {p.exam} sessions</small></div>
        )}
        <div className="row-end no-print"><button className="btn ghost" onClick={onNew}>New interview</button></div>
      </section>
    </div>
  );
}
