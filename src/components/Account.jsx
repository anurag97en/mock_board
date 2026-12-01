import { useState } from 'react';
import { cloudApi } from '../lib/cloud.js';
import { GOOGLE_LOGIN } from '../lib/config.js';

// What people agree to before anything is stored in their account (DPDP Act 2023: notice + consent).
export const CONSENT_EN = 'I agree that Mock Board stores my details, my interview answers and my voice recordings in my account, and that the site’s administrators can see them to run this service and give feedback. I can delete my account and all my data at any time from “My account”.';
export const CONSENT_HI = 'मैं सहमत हूँ कि मॉक बोर्ड मेरा विवरण, मेरे उत्तर और आवाज़ की रिकॉर्डिंग मेरे खाते में सहेजेगा, और सेवा चलाने व फ़ीडबैक देने के लिए साइट के प्रशासक इन्हें देख सकते हैं। मैं कभी भी “मेरा खाता” से अपना खाता और सारा डेटा हटा सकता/सकती हूँ।';

const ERRORS = [
  [/invalid login credentials/i, 'That email and password don’t match. Check them, or use “Forgot password”.'],
  [/email not confirmed/i, 'Please confirm your email first — open the link we sent you, then sign in.'],
  [/already registered|already exists/i, 'An account with this email already exists. Sign in instead.'],
  [/password should be|at least 6/i, 'Use a password of at least 8 characters.'],
  [/rate limit|too many/i, 'Too many attempts. Wait a minute and try again.'],
  [/failed to fetch|network/i, 'Can’t reach the server. Check your internet connection.'],
];
const friendly = (e) => (ERRORS.find(([re]) => re.test(e?.message || '')) || [null, e?.message || 'Something went wrong.'])[1];

// mode: signin | signup | reset | consent (signed in, consent not yet given) | newpass (from a reset email)
export default function Account({ mode: initial = 'signin', online, me, onConsented, onPasswordSet }) {
  const [mode, setMode] = useState(initial);
  const [f, setF] = useState({ name: '', email: '', password: '', agree: false });
  const [msg, setMsg] = useState(null); // { kind: 'ok' | 'err', text }
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const go = (m) => { setMode(m); setMsg(null); };

  const run = async (fn) => {
    setBusy(true); setMsg(null);
    try { await fn(await cloudApi()); } catch (e) { setMsg({ kind: 'err', text: friendly(e) }); } finally { setBusy(false); }
  };

  const submit = (e) => {
    e.preventDefault();
    if (mode === 'signin') run((api) => api.signIn(f.email.trim(), f.password));
    else if (mode === 'signup') {
      if (!f.agree) { setMsg({ kind: 'err', text: 'Please tick the box to agree before creating your account.' }); return; }
      if (f.password.length < 8) { setMsg({ kind: 'err', text: 'Use a password of at least 8 characters.' }); return; }
      run(async (api) => {
        const { needsConfirm } = await api.signUp(f.email.trim(), f.password, f.name.trim(), new Date().toISOString());
        if (needsConfirm) setMsg({ kind: 'ok', text: `Almost done: we sent a link to ${f.email.trim()}. Open it to confirm your email, then sign in here.` });
      });
    } else if (mode === 'reset') {
      run(async (api) => { await api.resetPassword(f.email.trim()); setMsg({ kind: 'ok', text: 'If that email has an account, a reset link is on its way. Open it on this device.' }); });
    } else if (mode === 'newpass') {
      if (f.password.length < 8) { setMsg({ kind: 'err', text: 'Use a password of at least 8 characters.' }); return; }
      run(async (api) => { await api.updatePassword(f.password); onPasswordSet?.(); });
    } else if (mode === 'consent') {
      if (!f.agree) { setMsg({ kind: 'err', text: 'Please tick the box to agree, or sign out.' }); return; }
      run(async (api) => onConsented?.(await api.saveProfile({ consent: true })));
    }
  };

  const title = { signin: 'Sign in', signup: 'Create your free account', reset: 'Reset your password', consent: 'One more step', newpass: 'Choose a new password' }[mode];
  const consentBox = (
    <label className="check consent">
      <input type="checkbox" checked={f.agree} onChange={set('agree')} />
      <span>{CONSENT_EN}<span lang="hi" className="hi">{CONSENT_HI}</span></span>
    </label>
  );

  return (
    <section className="band">
      <form className="panel auth" onSubmit={submit} noValidate>
        <h1>{title}</h1>
        {mode === 'signin' && <p className="sub">Sign in to practise. Your interviews and reports are saved to your account, so you can see them on any device.</p>}
        {mode === 'signup' && <p className="sub">Free. Your interviews and reports are saved to your account.</p>}
        {mode === 'consent' && <p className="sub">Signed in as {me?.email}. Before your interviews are saved, please read and agree:</p>}
        {!online && <p className="msg err">You’re offline. Connect to the internet to sign in.</p>}

        {mode === 'signup' && (
          <label className="field"><span>Full name</span>
            <input value={f.name} onChange={set('name')} autoComplete="name" required placeholder="Anjali Kumari" /></label>
        )}
        {['signin', 'signup', 'reset'].includes(mode) && (
          <label className="field"><span>Email</span>
            <input type="email" value={f.email} onChange={set('email')} autoComplete="email" required inputMode="email" /></label>
        )}
        {['signin', 'signup', 'newpass'].includes(mode) && (
          <label className="field"><span>{mode === 'newpass' ? 'New password' : 'Password'}</span>
            <input type="password" value={f.password} onChange={set('password')} required minLength={mode === 'signin' ? 1 : 8}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder={mode === 'signin' ? '' : 'At least 8 characters'} /></label>
        )}
        {(mode === 'signup' || mode === 'consent') && consentBox}

        {msg && <p className={'msg ' + msg.kind} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</p>}

        <button type="submit" className="btn primary wide" disabled={busy || !online}>
          {busy ? 'Please wait…' : { signin: 'Sign in', signup: 'Create account', reset: 'Send reset link', consent: 'Agree and continue', newpass: 'Save new password' }[mode]}
        </button>

        {GOOGLE_LOGIN && (mode === 'signin' || mode === 'signup') && (
          <button type="button" className="btn ghost wide" disabled={busy || !online} onClick={() => run((api) => api.signInGoogle())}>Continue with Google</button>
        )}

        <p className="auth-links">
          {mode === 'signin' && <><button type="button" className="link" onClick={() => go('signup')}>Create an account</button><button type="button" className="link" onClick={() => go('reset')}>Forgot password?</button></>}
          {(mode === 'signup' || mode === 'reset') && <button type="button" className="link" onClick={() => go('signin')}>I already have an account — sign in</button>}
          {mode === 'consent' && <button type="button" className="link" onClick={() => run((api) => api.signOut())}>Sign out instead</button>}
        </p>
      </form>
    </section>
  );
}
