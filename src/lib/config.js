// Build-time settings (Netlify → Site configuration → Environment variables, VITE_ prefix).
export const SUPABASE_URL = import.meta.env?.VITE_SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';
export const GOOGLE_LOGIN = import.meta.env?.VITE_GOOGLE_LOGIN === '1';
// Without Supabase settings the app runs as a self-contained demo: data stays in this browser,
// and a switcher lets you try the candidate, mentor and admin views.
export const DEMO = !(SUPABASE_URL && SUPABASE_ANON_KEY);
export const API_BASE = '/api';
