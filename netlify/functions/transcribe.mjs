// Server speech-to-text: one recorded answer in, transcript out (Groq Whisper large-v3, free tier).
import { json, handle, requireUser, checkAndCount, transcribe, sttConfigured } from '../lib/server.mjs';

const MAX_BYTES = 5 * 1024 * 1024; // Netlify request limit is ~6 MB; one answer at Opus quality is far smaller

export default async (req) => handle(async () => {
  if (req.method === 'GET') return json({ ok: true, configured: sttConfigured() });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!sttConfigured()) return json({ error: 'Transcription not configured (GROQ_API_KEY)' }, 503);
  const user = await requireUser(req);
  const form = await req.formData();
  const file = form.get('file');
  const lang = String(form.get('lang') || 'en');
  const seconds = Math.max(1, Math.min(600, Number(form.get('seconds')) || 60));
  const prev = String(form.get('prev') || '').slice(-300);
  if (!file || typeof file === 'string') return json({ error: 'no audio' }, 400);
  if (file.size > MAX_BYTES) return json({ error: 'audio too large' }, 413);
  await checkAndCount(user, 'stt_seconds', Math.round(seconds));
  const out = await transcribe(file, lang, prev);
  return json(out);
});
