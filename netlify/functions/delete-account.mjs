// "Delete my account and data" (DPDP Act right to erasure).
// Removes the user's recordings, then the auth user — the database cascades to profile, sessions, turns, reviews.
import { json, handle, requireUser, authConfigured } from '../lib/server.mjs';

const URL_ = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const KEY = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
const h = () => ({ apikey: KEY(), Authorization: `Bearer ${KEY()}`, 'Content-Type': 'application/json' });

async function listAll(prefix) {
  const r = await fetch(`${URL_()}/storage/v1/object/list/recordings`, { method: 'POST', headers: h(), body: JSON.stringify({ prefix, limit: 1000 }) });
  if (!r.ok) return [];
  const items = await r.json();
  const out = [];
  for (const it of items) {
    if (it.id) out.push(`${prefix}/${it.name}`);
    else out.push(...(await listAll(`${prefix}/${it.name}`))); // folder
  }
  return out;
}

export default async (req) => handle(async () => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!authConfigured()) return json({ error: 'accounts not configured' }, 503);
  const user = await requireUser(req);
  const files = await listAll(user.id);
  for (let i = 0; i < files.length; i += 100) {
    await fetch(`${URL_()}/storage/v1/object/recordings`, { method: 'DELETE', headers: h(), body: JSON.stringify({ prefixes: files.slice(i, i + 100) }) });
  }
  const r = await fetch(`${URL_()}/auth/v1/admin/users/${user.id}`, { method: 'DELETE', headers: h() });
  if (!r.ok) return json({ error: 'could not delete account' }, 502);
  return json({ ok: true, filesDeleted: files.length });
});
