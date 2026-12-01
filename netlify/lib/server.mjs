// Shared server helpers for Netlify Functions: auth, per-user daily limits, AI providers.
// Everything here runs on Netlify's servers — API keys never reach the browser.

const env = (k, d = '') => process.env[k] ?? d;

export const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

const SUPA_URL = () => env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
const SUPA_SERVICE = () => env('SUPABASE_SERVICE_ROLE_KEY');
export const authConfigured = () => !!(SUPA_URL() && SUPA_SERVICE());

/* ---------------- auth: verify the Supabase login token sent by the app ---------------- */
export async function requireUser(req) {
  if (!authConfigured()) {
    // Demo / local mode: no accounts configured. Allowed only if explicitly enabled.
    if (env('ALLOW_ANONYMOUS') === '1') return { id: null, demo: true };
    throw Object.assign(new Error('Server not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'), { status: 503 });
  }
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) throw Object.assign(new Error('Please sign in'), { status: 401 });
  const r = await fetch(`${SUPA_URL()}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: SUPA_SERVICE() } });
  if (!r.ok) throw Object.assign(new Error('Session expired — please sign in again'), { status: 401 });
  const u = await r.json();
  return { id: u.id, email: u.email };
}

async function rest(path, init = {}) {
  const r = await fetch(`${SUPA_URL()}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPA_SERVICE(), Authorization: `Bearer ${SUPA_SERVICE()}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`db ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return r.status === 204 ? null : r.json().catch(() => null);
}

/* ---------------- per-user daily limits (protect the free tiers) ---------------- */
export const LIMITS = {
  ai_call: () => Number(env('AI_CALLS_PER_DAY', '80')),
  stt_seconds: () => Number(env('STT_MINUTES_PER_DAY', '45')) * 60,
};

export async function checkAndCount(user, kind, amount = 1) {
  if (!user?.id || !authConfigured()) return;
  const since = new Date(); since.setUTCHours(0, 0, 0, 0);
  const rows = await rest(`usage?select=amount&user_id=eq.${user.id}&kind=eq.${kind}&created_at=gte.${since.toISOString()}`);
  const used = (rows || []).reduce((s, r) => s + Number(r.amount), 0);
  if (used + amount > LIMITS[kind]()) {
    throw Object.assign(new Error(kind === 'ai_call' ? 'Daily AI limit reached — the built-in question bank will continue.' : 'Daily transcription limit reached — browser transcription will be used.'), { status: 429 });
  }
  await rest('usage', { method: 'POST', body: JSON.stringify({ user_id: user.id, kind, amount }), headers: { Prefer: 'return=minimal' } });
}

/* ---------------- AI text providers (free by default: Groq) ---------------- */
export function aiProvider() {
  const p = env('AI_PROVIDER');
  if (p) return p;
  if (env('GROQ_API_KEY')) return 'groq';
  if (env('GEMINI_API_KEY')) return 'gemini';
  if (env('ANTHROPIC_API_KEY')) return 'anthropic';
  return '';
}

function extractJSON(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('AI reply had no JSON');
  return JSON.parse(m[0]);
}

export async function aiJSON(system, user, maxTokens = 800) {
  const p = aiProvider();
  if (p === 'groq') {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env('GROQ_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env('GROQ_MODEL', 'openai/gpt-oss-120b'),
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        response_format: { type: 'json_object' }, temperature: maxTokens > 1000 ? 0.3 : 0.7, max_completion_tokens: maxTokens + 1500,
      }),
    });
    if (!r.ok) throw new Error(`groq ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const d = await r.json();
    return extractJSON(d.choices?.[0]?.message?.content);
  }
  if (p === 'gemini') {
    const model = env('GEMINI_MODEL', 'gemini-flash-latest');
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': env('GEMINI_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.7, maxOutputTokens: maxTokens + 1200 },
      }),
    });
    if (!r.ok) throw new Error(`gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const d = await r.json();
    return extractJSON(d.candidates?.[0]?.content?.parts?.map((x) => x.text).join(''));
  }
  if (p === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env('ANTHROPIC_MODEL', 'claude-sonnet-5-5'), max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!r.ok) throw new Error(`anthropic ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const d = await r.json();
    return extractJSON((d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join(''));
  }
  throw Object.assign(new Error('No AI provider configured'), { status: 503 });
}

/* ---------------- speech to text (free: Groq Whisper) ---------------- */
export const sttConfigured = () => !!env('GROQ_API_KEY');

// Phrases Whisper is known to invent on silence or noise (from subtitle training data).
const PHANTOM = /^(thank you\.?|thanks for watching\.?|please subscribe\.?|subtitles by .*|you|bye\.?|धन्यवाद।?|सब्सक्राइब करें।?|शुक्रिया।?|\.+)$/i;

// prev: the end of the transcript so far. Whisper uses it as context, which keeps spelling and
// script consistent across the short pieces sent while the candidate is still speaking.
export async function transcribe(file, lang, prev = '') {
  const fd = new FormData();
  fd.append('file', file, file.name || 'answer.webm');
  fd.append('model', env('STT_MODEL', 'whisper-large-v3'));
  fd.append('response_format', 'verbose_json');
  fd.append('temperature', '0');
  if (lang === 'en') fd.append('language', 'en');
  else if (lang === 'hi') fd.append('language', 'hi'); // also stops Hindi coming back in Urdu script
  // A short prompt nudges Whisper toward exam vocabulary and natural Hinglish spelling.
  const base = lang === 'en'
    ? 'Civil services interview answer. District Magistrate, governance, Constitution, Bihar, UPSC.'
    : 'सिविल सेवा साक्षात्कार का उत्तर। जिलाधिकारी, governance, संविधान, बिहार, UPSC, policy.';
  fd.append('prompt', prev ? `${base} ${String(prev).slice(-160)}` : base);
  const r = await fetch(`${env('GROQ_API_BASE', 'https://api.groq.com')}/openai/v1/audio/transcriptions`, {
    method: 'POST', headers: { Authorization: `Bearer ${env('GROQ_API_KEY')}` }, body: fd,
  });
  if (!r.ok) {
    const err = new Error(`whisper ${r.status}: ${(await r.text()).slice(0, 200)}`);
    if (r.status === 429) err.status = 429; // rate limited: the app waits and retries
    throw err;
  }
  const d = await r.json();
  // Drop pieces Whisper itself marks as probably not speech, and its stock phantom phrases.
  const segs = Array.isArray(d.segments) ? d.segments : null;
  const text = segs
    ? segs.filter((s) => !(s.no_speech_prob > 0.6 && s.avg_logprob < -0.7)).map((s) => String(s.text || '').trim()).filter((t) => t && !PHANTOM.test(t)).join(' ')
    : String(d.text || '').trim();
  return { text: PHANTOM.test(text.trim()) ? '' : text.trim(), duration: Number(d.duration) || 0, language: d.language };
}

export async function handle(fn) {
  try { return await fn(); }
  catch (e) { return json({ error: e.message || 'failed' }, e.status || 502); }
}
