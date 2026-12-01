import { useEffect, useMemo, useState } from 'react';
import { cloudApi } from '../lib/cloud.js';
import { analyzeSession, mergeAI } from '../lib/report/analyze.js';
import { ROOMS } from '../three/rooms.js';

const LANG = { en: 'English', hi: 'हिंदी', mixed: 'Mixed' };
const fmtDate = (t) => (t ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const fmtDay = (t) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const roomName = (p) => ROOMS[p?.room]?.name.en || p?.exam || '';
const report = (s) => { try { return mergeAI(analyzeSession(s, []), s.ai); } catch { return null; } };

// CSV that opens correctly in Excel, including Hindi (UTF-8 with BOM).
function downloadCsv(name, rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export default function Admin({ me, confirm }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('interviews');
  const [q, setQ] = useState('');
  const [person, setPerson] = useState(null); // filter interviews to one person
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState('');

  const load = async () => {
    setErr('');
    try {
      const api = await cloudApi();
      const [stats, users, sessions] = await Promise.all([api.adminStats(), api.listUsers(), api.listAllSessions()]);
      setData({ stats, users, sessions });
    } catch (e) { setErr(e.message || 'Could not load the data.'); }
  };
  useEffect(() => { load(); }, []);

  const counts = useMemo(() => {
    const c = {};
    for (const s of data?.sessions || []) c[s.userId] = (c[s.userId] || 0) + 1;
    return c;
  }, [data]);

  if (openId) return <SessionDetail id={openId} confirm={confirm} onBack={() => setOpenId(null)} onDeleted={() => { setOpenId(null); load(); }} />;

  const needle = q.trim().toLowerCase();
  const users = (data?.users || []).filter((u) => !needle || [u.name, u.email, u.district, u.state].some((x) => (x || '').toLowerCase().includes(needle)));
  const sessions = (data?.sessions || []).filter((s) => (!person || s.userId === person.id)
    && (!needle || [s.candidate?.name, s.candidate?.email, s.profile?.name, s.exam, roomName(s.profile)].some((x) => (x || '').toLowerCase().includes(needle))));
  const st = data?.stats || {};
  const maxDay = Math.max(1, ...(st.daily || []).map((d) => d.sessions));

  const exportPeople = () => downloadCsv(`mock-board-people-${new Date().toISOString().slice(0, 10)}.csv`, (data?.users || []).map((u) => ({
    name: u.name, email: u.email, role: u.role, joined: u.createdAt, consent_given: u.consentAt || '', exam: u.exam, language: u.lang,
    state: u.state, district: u.district, graduation: u.graduation, optional_subject: u.optional, work: u.work, hobbies: u.hobby,
    service: u.service, notes: u.notes, interviews: counts[u.id] || 0,
  })));
  const exportAnswers = async () => {
    setBusy('answers');
    try { downloadCsv(`mock-board-answers-${new Date().toISOString().slice(0, 10)}.csv`, await (await cloudApi()).exportAnswers()); }
    catch (e) { setErr(e.message); } finally { setBusy(''); }
  };
  const setRole = async (u, role) => {
    if (!(await confirm(role === 'admin' ? `Make ${u.name || u.email} an admin? They will see everyone’s data, like you.` : `Remove admin access from ${u.name || u.email}?`, { yes: 'Yes, change', no: 'Cancel' }))) return;
    try { await (await cloudApi()).setRole(u.id, role); load(); } catch (e) { setErr(e.message); }
  };

  return (
    <section className="band admin">
      <div className="admin-head">
        <div>
          <h1>Admin</h1>
          <p className="sub">Everyone who has signed up and every interview saved to an account. Only admins can open this page.</p>
        </div>
        <div className="row-end tight">
          <button className="btn small ghost" onClick={load}>Refresh</button>
          <button className="btn small ghost" onClick={exportPeople} disabled={!data?.users.length}>Download people (CSV)</button>
          <button className="btn small ghost" onClick={exportAnswers} disabled={!data?.sessions.length || busy === 'answers'}>{busy === 'answers' ? 'Preparing…' : 'Download all answers (CSV)'}</button>
        </div>
      </div>

      {err && <p className="msg err" role="alert">{err}</p>}
      {!data && !err && <p className="empty">Loading…</p>}

      {data && (
        <>
          <div className="scores mini stats">
            {[
              [data.users.length, 'People signed up'],
              [st.sessions_total ?? data.sessions.length, 'Interviews'],
              [st.sessions_7d ?? '—', 'Interviews, last 7 days'],
              [st.avg_delivery ?? '—', 'Average delivery score /10'],
              [st.stt_minutes_30d ?? '—', 'Whisper minutes, 30 days'],
              [st.ai_calls_30d ?? '—', 'AI calls, 30 days'],
            ].map(([v, k]) => <div className="score" key={k}><div className="v">{v}</div><div className="k">{k}</div></div>)}
          </div>

          {!!st.daily?.length && (
            <figure className="daily" aria-label="Interviews per day, last 14 days">
              <figcaption>Interviews per day — last 14 days</figcaption>
              <div className="bars">
                {st.daily.map((d) => (
                  <div key={d.day} className="bar" title={`${fmtDay(d.day)}: ${d.sessions}`}>
                    <span className="n">{d.sessions || ''}</span>
                    <i style={{ height: `${(d.sessions / maxDay) * 100}%` }} />
                    <small>{new Date(d.day).getDate()}</small>
                  </div>
                ))}
              </div>
            </figure>
          )}

          <div className="admin-tools">
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === 'interviews'} className={tab === 'interviews' ? 'on' : ''} onClick={() => setTab('interviews')}>Interviews ({data.sessions.length})</button>
              <button role="tab" aria-selected={tab === 'people'} className={tab === 'people' ? 'on' : ''} onClick={() => setTab('people')}>People ({data.users.length})</button>
            </div>
            <input type="search" className="search" placeholder="Search name, email, district…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          </div>

          {tab === 'interviews' && (
            <>
              {person && <p className="filter-note">Showing interviews by <b>{person.name || person.email}</b> <button className="link" onClick={() => setPerson(null)}>Show everyone</button></p>}
              {!sessions.length ? <p className="empty">{data.sessions.length ? 'No interviews match.' : 'No interviews yet. They appear here when signed-in visitors finish an interview.'}</p> : (
                <div className="tablewrap">
                  <table className="grid">
                    <thead><tr><th>Date</th><th>Candidate</th><th>Board</th><th>Language</th><th className="num">Questions</th><th className="num">Overall /10</th><th className="num">Marks</th><th /></tr></thead>
                    <tbody>
                      {sessions.map((s) => {
                        const sum = s.result?.summary; // saved with the interview (on-device estimate)
                        const marks = Number(s.ai?.indicativeMarks) || sum?.marks;
                        return (
                          <tr key={s.remoteId}>
                            <td>{fmtDate(s.startedAt)}</td>
                            <td><b>{s.candidate?.name || s.profile?.name || '—'}</b><small>{s.candidate?.email}</small></td>
                            <td>{roomName(s.profile)}<small>{s.exam}</small></td>
                            <td>{LANG[s.lang] || s.lang}</td>
                            <td className="num">{s.turnCount ?? '—'}</td>
                            <td className="num">{sum?.overall ?? s.result?.scores?.overall ?? '—'}{s.ai ? <small>AI reviewed</small> : null}</td>
                            <td className="num">{marks ?? '—'}{marks ? <small>/{s.exam === 'BPSC' ? 120 : 275}</small> : null}</td>
                            <td><button className="btn small ghost" onClick={() => setOpenId(s.remoteId)}>Open</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {tab === 'people' && (
            !users.length ? <p className="empty">{data.users.length ? 'No one matches.' : 'No one has signed up yet.'}</p> : (
              <div className="tablewrap">
                <table className="grid">
                  <thead><tr><th>Name</th><th>Joined</th><th>Exam</th><th>From</th><th>Background</th><th>Consent</th><th className="num">Interviews</th><th>Role</th></tr></thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td><b>{u.name || '—'}</b><small>{u.email}</small></td>
                        <td>{fmtDay(u.createdAt)}</td>
                        <td>{u.exam}<small>{LANG[u.lang] || u.lang}</small></td>
                        <td>{[u.district, u.state].filter(Boolean).join(', ') || '—'}</td>
                        <td className="wrap">{[u.graduation, u.optional && `Optional: ${u.optional}`, u.work, u.hobby && `Hobbies: ${u.hobby}`].filter(Boolean).join(' · ') || '—'}</td>
                        <td>{u.consentAt ? fmtDay(u.consentAt) : <span className="warn-txt">Not given</span>}</td>
                        <td className="num">{counts[u.id] ? <button className="link" onClick={() => { setPerson(u); setTab('interviews'); setQ(''); }}>{counts[u.id]}</button> : 0}</td>
                        <td>
                          {u.id === me?.id ? <span>{u.role} (you)</span> : (
                            <select value={u.role === 'admin' ? 'admin' : 'candidate'} onChange={(e) => setRole(u, e.target.value)} aria-label={`Role of ${u.name || u.email}`}>
                              <option value="candidate">Candidate</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </>
      )}
    </section>
  );
}

function SessionDetail({ id, onBack, onDeleted, confirm }) {
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    cloudApi().then((api) => api.getSession(id)).then((x) => alive && setS(x)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [id]);

  const del = async () => {
    if (!(await confirm('Delete this interview and its recordings for good? The candidate will no longer see it in their account either.', { yes: 'Delete', no: 'Cancel' }))) return;
    try { await (await cloudApi()).deleteSession(id); onDeleted(); } catch (e) { setErr(e.message); }
  };

  const r = s && report(s);
  const p = s?.profile || {};
  // Prefer the scores the candidate saw (computed on their device with the full session);
  // recompute only when the AI review has changed them or no summary was saved.
  const fin = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);
  const sum = s?.result?.summary;
  const overall = (s?.ai ? fin(r?.overall) : null) ?? fin(sum?.overall) ?? fin(r?.overall);
  const marks = (s?.ai ? fin(r?.marks?.value) : null) ?? fin(sum?.marks) ?? fin(r?.marks?.value);
  const maxMarks = r?.maxMarks || (s?.exam === 'BPSC' ? 120 : 275);
  const mins = s ? Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000)) : 0;
  const details = [
    ['Home', [p.district, p.state].filter(Boolean).join(', ')], ['Graduation', p.graduation], ['Optional', p.optional],
    ['Work', p.work], ['Hobbies', p.hobby], ['Service preference', p.service], ['Notes', p.notes],
  ].filter(([, v]) => v);

  return (
    <section className="band admin">
      <p><button className="btn small ghost" onClick={onBack}>← All interviews</button></p>
      {err && <p className="msg err" role="alert">{err}</p>}
      {!s && !err && <p className="empty">Loading…</p>}
      {s && (
        <div className="report">
          <div className="report-head">
            <div>
              <h1>{s.candidate?.name || p.name || 'Candidate'}</h1>
              <p className="sub">{s.candidate?.email} · {fmtDate(s.startedAt)} · {mins} min · {roomName(p)} · {LANG[s.lang] || s.lang}{s.usedAI ? ' · AI interviewer' : ''}</p>
            </div>
            <button className="btn small danger" onClick={del}>Delete interview</button>
          </div>

          <div className="scores mini">
            <div className="score"><div className="v">{overall ?? '—'}<small>/10</small></div><div className="k">Overall{s.ai ? ' (with AI review)' : ''}</div></div>
            <div className="score"><div className="v">{marks ?? '—'}<small>/{maxMarks}</small></div><div className="k">Indicative marks</div></div>
            <div className="score"><div className="v">{s.result?.scores?.overall ?? '—'}<small>/10</small></div><div className="k">Delivery</div></div>
            <div className="score"><div className="v">{s.turns.filter((t) => !t.skipped && t.answer).length}<small>/{s.turns.length}</small></div><div className="k">Questions answered</div></div>
          </div>
          {s.ai?.verdict && <p className="verdict">{s.ai.verdict}</p>}

          {!!details.length && (
            <div className="panel">
              <h2>Candidate’s details</h2>
              <dl className="kv">{details.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </div>
          )}

          <div className="panel">
            <h2>Questions and answers</h2>
            <ol className="turns">
              {s.turns.map((t, i) => {
                const q = r?.perQ[i];
                return (
                  <li className="turn" key={i}>
                    <p className="q"><b>{t.member}</b>{t.question}</p>
                    <p className={'a' + (t.skipped || !t.answer ? ' skipped' : '')}>{t.skipped ? '(skipped)' : t.answer || '(no answer)'}</p>
                    <div className="m">
                      {fin(q?.score) != null && <span>Score {q.score}/10</span>}
                      {t.metrics?.seconds != null && <span>{Math.round(t.metrics.seconds)} s</span>}
                      {t.metrics?.words != null && <span>{t.metrics.words} words</span>}
                      <span>{{ whisper: 'Whisper', browser: 'Browser speech', typed: 'Typed' }[t.sttSource] || t.sttSource}</span>
                      {t.audioUrl && <audio controls preload="none" src={t.audioUrl} />}
                    </div>
                    {(q?.ai?.whatWorked || q?.ai?.missed?.length > 0) && (
                      <p className="fb">
                        {q.ai.whatWorked && <><b>What worked:</b> {q.ai.whatWorked} </>}
                        {q.ai.missed?.length > 0 && <><b>Missed:</b> {q.ai.missed.join('; ')}</>}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
