import { useEffect, useRef, useState } from 'react';
import Setup from './components/Setup.jsx';
import Room from './components/Room.jsx';
import Report from './components/Report.jsx';
import Account from './components/Account.jsx';
import Admin from './components/Admin.jsx';
import { aiAvailable } from './lib/interviewer.js';
import { loadSessions, storeProfile, sessionFromEngine, deleteSession } from './lib/sessions.js';
import { cloudOn, cloudApi, cachedMe, cacheMe, uploadSession, syncPending, deleteRemote, syncState } from './lib/cloud.js';

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const u = () => setOn(navigator.onLine);
    addEventListener('online', u); addEventListener('offline', u);
    return () => { removeEventListener('online', u); removeEventListener('offline', u); };
  }, []);
  return on;
}

// In-page confirm (browser confirm() is blocked in some embeds).
function useConfirm() {
  const [ask, setAsk] = useState(null);
  const resolver = useRef(null);
  // labels: optional { yes, no } button text (e.g. in Hindi).
  const confirm = (msg, labels = {}) => new Promise((res) => { resolver.current?.(false); resolver.current = res; setAsk({ msg, ...labels }); });
  const answer = (v) => { setAsk(null); const r = resolver.current; resolver.current = null; r?.(v); };
  const dialog = ask && (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="cf-msg" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); answer(false); } }}>
      <div className="modal-box">
        <p id="cf-msg">{ask.msg}</p>
        <div className="row-end">
          <button className="btn ghost" onClick={() => answer(false)} autoFocus>{ask.no || 'Cancel'}</button>
          <button className="btn primary" onClick={() => answer(true)}>{ask.yes || 'Yes'}</button>
        </div>
      </div>
    </div>
  );
  return [confirm, dialog];
}

// Who is signed in (only when accounts are configured). me = their profile row, incl. role and consent.
function useAuth(online) {
  const [auth, setAuth] = useState({ ready: !cloudOn, user: null, me: null, recovery: false });
  useEffect(() => {
    if (!cloudOn) return;
    let alive = true;
    const refresh = async (api, user, event) => {
      let me = null;
      if (user) {
        try { me = await api.getProfile(); cacheMe(me); }
        catch { const c = cachedMe(); me = c?.id === user.id ? c : null; } // offline: last known profile
      } else cacheMe(null);
      if (alive) setAuth((a) => ({ ready: true, user, me, recovery: event === 'PASSWORD_RECOVERY' || (a.recovery && !!user && event !== 'SIGNED_OUT') }));
    };
    cloudApi().then(async (api) => {
      let lastId;
      const user = await api.init((u, event) => {
        // Token refreshes fire often; only reload the profile when the person changes.
        if (u?.id === lastId && event !== 'USER_UPDATED' && event !== 'PASSWORD_RECOVERY') return;
        lastId = u?.id; refresh(api, u, event);
      });
      lastId = user?.id;
      await refresh(api, user);
    }).catch(() => alive && setAuth({ ready: true, user: null, me: null, recovery: false, failed: true }));
    return () => { alive = false; };
  }, []);

  // Upload anything waiting whenever the person is signed in and online.
  useEffect(() => { if (auth.user && online) syncPending(auth.user.id); }, [auth.user?.id, online]);
  useEffect(() => {
    if (!auth.user) return;
    const onChange = (e) => { if (e.detail?.owner === auth.user.id && navigator.onLine) uploadSession(e.detail).catch(() => {}); };
    addEventListener('mb:session-changed', onChange);
    return () => removeEventListener('mb:session-changed', onChange);
  }, [auth.user?.id]);

  const setMe = (me) => { cacheMe(me); setAuth((a) => ({ ...a, me })); };
  const doneRecovery = () => setAuth((a) => ({ ...a, recovery: false }));
  return [auth, setMe, doneRecovery];
}

export default function App() {
  const online = useOnline();
  const [view, setView] = useState('setup');
  const [profile, setProfile] = useState(null);
  const [report, setReport] = useState(null);
  const [aiOk, setAiOk] = useState(false);
  const [confirm, dialog] = useConfirm();
  const [auth, setMe, doneRecovery] = useAuth(online);
  const isAdmin = auth.me?.role === 'admin';

  useEffect(() => { aiAvailable().then(setAiOk); }, [online]);
  useEffect(() => { if ((view === 'admin' && !isAdmin && auth.ready) || (view === 'account' && !auth.user)) setView('setup'); }, [view, isAdmin, auth.ready, auth.user]);

  const go = async (v) => {
    if (view === 'room' && !(await confirm('Leave the interview? This session will not be saved.'))) return;
    setView(v); scrollTo({ top: 0 });
  };

  const start = (p) => {
    if (!p.retry) {
      storeProfile(p);
      // Keep the account's details in step with the form, so the admin page shows them.
      if (auth.user && online) cloudApi().then((api) => api.saveProfile(p)).then((me) => me && setMe(me)).catch(() => {});
    }
    setProfile(p); setView('room'); scrollTo({ top: 0 });
  };
  const done = async (engine) => {
    if (!engine.turns.length) { setView('setup'); return; }
    const { session, audio } = await sessionFromEngine(engine, auth.user?.id || null);
    if (auth.user && navigator.onLine) uploadSession(session).catch(() => {}); // retried later if it fails
    setReport({ session, audio }); setView('report'); scrollTo({ top: 0 });
  };

  // With accounts on: people sign in (and agree to the consent text) before practising.
  // Offline with no account they can still practise; nothing is uploaded for them.
  const needsAccount = cloudOn && auth.ready && (!auth.user ? online : auth.me && !auth.me.consentAt);
  const accountMode = auth.user ? 'consent' : 'signin';

  let body;
  if (cloudOn && !auth.ready) body = <section className="band"><p className="empty">Loading…</p></section>;
  else if (auth.recovery && auth.user) body = <Account key="newpass" mode="newpass" online={online} me={auth.me} onPasswordSet={doneRecovery} />;
  else if (view === 'setup' && needsAccount) body = <Account key={accountMode} mode={accountMode} online={online} me={auth.me || auth.user} onConsented={setMe} />;
  else if (view === 'setup') body = <Setup online={online} aiOk={aiOk} onStart={start} prefill={{ name: auth.me?.name || '' }} offlineNoAccount={cloudOn && !auth.user} />;
  else if (view === 'room') body = <Room profile={profile} aiOk={aiOk} onDone={done} confirm={confirm} />;
  else if (view === 'report' && report) body = <Report key={report.session.id} session={report.session} audio={report.audio} online={online} onNew={() => setView('setup')}
    onRetry={(turns) => start({ ...report.session.profile, retry: turns.map((t) => ({ member: t.memberId || 'chair', question: t.question, cat: t.cat, real: !!t.real })) })} />;
  else if (view === 'history') body = <History confirm={confirm} userId={auth.user?.id || null} open={(s) => { setReport({ session: s, audio: {} }); setView('report'); }} />;
  else if (view === 'admin' && isAdmin) body = <Admin me={auth.me} confirm={confirm} />;
  else if (view === 'account' && auth.user) body = <MyAccount me={auth.me} user={auth.user} online={online} confirm={confirm} />;

  return (
    <>
      <header className="top">
        <button className="brand" onClick={() => go('setup')}>
          <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2.2" />
            {[0, 30, 60, 90, 120, 150].map((a) => <line key={a} x1="20" y1="5" x2="20" y2="35" stroke="currentColor" strokeWidth="1.1" transform={`rotate(${a} 20 20)`} />)}
            <circle cx="20" cy="20" r="3.2" fill="currentColor" /></svg>
          <span><b>Mock Board</b><small>सिविल सेवा साक्षात्कार अभ्यास</small></span>
        </button>
        <nav>
          <button className={view === 'setup' ? 'on' : ''} onClick={() => go('setup')}>New interview</button>
          <button className={view === 'history' ? 'on' : ''} onClick={() => go('history')}>Past sessions</button>
          {isAdmin && <button className={view === 'admin' ? 'on' : ''} onClick={() => go('admin')}>Admin</button>}
          {cloudOn && auth.user && <button className={view === 'account' ? 'on' : ''} onClick={() => go('account')}>My account</button>}
          <span className={'net ' + (online ? 'up' : 'down')}>{online ? 'Online' : 'Offline'}</span>
        </nav>
      </header>

      <main>{body}</main>

      <footer className="foot">Practice tool — feedback is indicative, not an official assessment. Works offline after the first visit.</footer>
      {dialog}
    </>
  );
}

function History({ open, confirm, userId }) {
  // On a shared device each account sees only its own interviews (plus ones made without an account).
  const mine = () => loadSessions().filter((s) => !s.owner || s.owner === userId);
  const [list, setList] = useState(mine);
  useEffect(() => {
    // Reflect uploads finishing in the background.
    const t = setInterval(() => setList(mine()), 2000);
    return () => clearInterval(t);
  }, [userId]);
  return (
    <section className="band">
      <div className="panel narrow">
        <h1>Past sessions</h1>
        <p className="sub">{cloudOn && userId ? 'Saved in this browser and to your account.' : 'Stored only in this browser.'}</p>
        {list.length === 0 && <p className="empty">No interviews yet. Your reports will appear here after your first session.</p>}
        <ul className="hist">
          {list.map((s) => {
            const sync = syncState(s);
            return (
              <li key={s.id}>
                <div>
                  <b>{s.profile.exam} · {s.profile.lang === 'hi' ? 'हिंदी' : s.profile.lang === 'mixed' ? 'Mixed' : 'English'}</b>
                  <span>{new Date(s.startedAt).toLocaleString()} · {s.turns.length} questions · delivery {s.result.scores.overall}/10{s.ai ? ' · AI reviewed' : ''}
                    {sync && <em className={'sync ' + sync}>{{ saved: ' · ✓ Saved to your account', uploading: ' · Uploading…', pending: ' · Waiting to upload' }[sync]}</em>}</span>
                </div>
                <div className="row-end tight">
                  <button className="btn small ghost" onClick={() => open(s)}>Open</button>
                  <button className="btn small danger" onClick={async () => {
                    if (!(await confirm(s.remoteId ? 'Delete this session from this browser and from your account?' : 'Delete this session?'))) return;
                    deleteSession(s); setList(mine());
                    if (s.remoteId) deleteRemote(s.remoteId);
                  }}>Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function MyAccount({ me, user, online, confirm }) {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const signOut = async () => { await (await cloudApi()).signOut(); };
  const del = async () => {
    if (!(await confirm('Delete your account, all your saved interviews and all your recordings for good? This cannot be undone.', { yes: 'Delete everything', no: 'Keep my account' }))) return;
    setBusy(true); setMsg(null);
    try {
      await (await cloudApi()).deleteMyData();
      // Also clear this person's interviews from this browser.
      for (const s of loadSessions()) if (s.owner === user.id) deleteSession(s);
    } catch (e) { setMsg(`Couldn’t delete the account: ${e.message}. Please try again later.`); }
    setBusy(false);
  };
  return (
    <section className="band">
      <div className="panel narrow">
        <h1>My account</h1>
        <dl className="kv">
          <div><dt>Name</dt><dd>{me?.name || '—'}</dd></div>
          <div><dt>Email</dt><dd>{me?.email || user.email}</dd></div>
          {me?.role && me.role !== 'candidate' && <div><dt>Role</dt><dd>{me.role}</dd></div>}
          <div><dt>Consent given</dt><dd>{me?.consentAt ? new Date(me.consentAt).toLocaleString() : '—'}</dd></div>
        </dl>
        <p className="fine">Your interviews, answers and recordings are saved to this account. The site’s administrators can see them to run the service and give feedback.</p>
        {msg && <p className="msg err" role="alert">{msg}</p>}
        <div className="row-end" style={{ marginTop: 18 }}>
          <button className="btn small danger" onClick={del} disabled={busy || !online}>{busy ? 'Deleting…' : 'Delete my account and data'}</button>
          <button className="btn small ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>
    </section>
  );
}
