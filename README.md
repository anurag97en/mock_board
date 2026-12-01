# Mock Board — 3D civil services interview practice (UPSC / BPSC)

The candidate sits in a 3D board room in the browser. Each board member is a separate 3D figure. Members ask questions aloud and their mouths move. The camera cuts to whoever is talking: the member asking, then the candidate while they answer. The candidate's avatar mouth moves with their microphone.

## What's included

| Area | Status |
|---|---|
| 3D board rooms: UPSC (5 members), and BPSC boards Ganga, Son, Bagmati and Mahananda (Chairman + 3 members) | ✅ |
| Real 70th-BPSC questions (846 from 56 transcripts; 356 rewritten in clean English + Hindi and asked in the rooms) | ✅ in the app, AI prompts and database seed |
| Voice: spoken questions, live transcription in Hindi, Hinglish and English, recording | ✅ |
| **Report**: indicative marks (/275 UPSC, /120 BPSC), the 7 UPSC personality qualities, per-question structure checks + better-answer outlines (AI), delivery chart, topics, practice plan, retry weakest questions, progress trend, print/PDF | ✅ |
| Offline mode (installable PWA) | ✅ |
| Database + security rules (candidate / mentor / admin), tested on Postgres | ✅ `supabase/` |
| Server functions: login check, daily limits, Whisper transcription, AI interviewer, delete account | ✅ `netlify/` |
| **Accounts**: sign-up with a consent box, sign-in, password reset, "My account" with delete-everything; every interview uploads to the person's account | ✅ when Supabase is set up (below) |
| **Admin page**: everyone who signed up, every interview with answers, scores and recordings, search, CSV downloads, delete, make someone admin | ✅ |
| Mentor review screens | ⏳ next (the database rules and data layer exist) |

## Run it on your computer

```bash
npm install
npm run dev          # http://localhost:5173 — use Chrome or Edge for voice
```

With no settings, the app runs entirely in the browser: question bank, browser speech recognition, sessions saved on the device.

### Fast, accurate voice typing (Whisper) — recommended
The browser's own speech recognition is slow and often wrong for Indian English, Hindi and Hinglish, and Brave blocks it completely. With a free Groq key, the app sends each stretch of your answer to Whisper as soon as you pause, so the text appears about a second later and is far more accurate. It works in every browser, including Brave.

1. Get a free key at console.groq.com → API Keys (no card needed).
2. Create a file named `.env.local` in this folder with one line: `GROQ_API_KEY=your-key-here`
3. Stop and restart `npm run dev`. The setup screen then says "Fast, accurate voice typing is on (Whisper)".

The key stays on your computer: `npm run dev` runs the app's server functions locally, and `.env.local` is excluded from git. The same key also turns on the AI interviewer. Your answers' audio is sent to Groq for transcription.

In the room: each answer has up to 1 minute (3 when typing), with a countdown. "■ End interview" (or Esc) ends at any point and keeps the answer in progress.

## Free services (all optional, all free tiers)

| Service | Used for | Free tier |
|---|---|---|
| **Groq** (console.groq.com) | Whisper large-v3 speech-to-text; `openai/gpt-oss-120b` for AI questions and feedback | Free, no card. Rate-limited per day. |
| **Supabase** (supabase.com) | Logins, Postgres database, recording storage | Free. 500 MB database, 1 GB files. Projects pause after 1 week idle. |
| **Netlify** | Hosting + functions | Free |

Instead of Groq for the AI part, you can set `GEMINI_API_KEY` (Google's free tier) or `ANTHROPIC_API_KEY` (paid).

### Netlify environment variables

| Name | Where to get it |
|---|---|
| `GROQ_API_KEY` | Groq console → API Keys |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (server only, never `VITE_`) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Same page (the public "anon" key) |
| `AI_CALLS_PER_DAY` (default 80), `STT_MINUTES_PER_DAY` (default 45) | Per-user daily limits that keep you inside the free tiers |
| Optional: `AI_PROVIDER` (`groq` / `gemini` / `anthropic`), `GROQ_MODEL`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` | |

### Accounts and the admin page (Supabase, once, about 10 minutes)
Without this, everything stays in each visitor's browser and you can't see it. With it, visitors sign up (and tick a consent box) before practising, each finished interview is uploaded to their account, and you see everything on the **Admin** page.

1. supabase.com → New project (free). Pick the Mumbai region for India.
2. SQL Editor → New query → paste and run `supabase/schema.sql`, then `supabase/seed_questions.sql`, then `supabase/seed_bpsc70.sql`.
3. Authentication → Sign In / Providers: Email is on by default. "Confirm email" makes people click a link before their first sign-in; you can turn it off while testing. To offer Google sign-in, set it up there and add `VITE_GOOGLE_LOGIN=1`.
4. Authentication → URL Configuration → Site URL: `http://localhost:5173` for now (your Netlify address once deployed; add both under Redirect URLs).
5. Project Settings → API (Data API and API Keys) → copy the values into `.env.local`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=the "anon" / publishable key
   SUPABASE_URL=https://xxxx.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=the "service_role" / secret key   (server only, never VITE_)
   ```
6. Stop and restart `npm run dev`. The app now shows a sign-in screen. Create your own account.
7. Make yourself admin (SQL Editor): `update profiles set role = 'admin' where email = 'you@example.com';` then reload the app. **Admin** appears in the menu.

What the Admin page shows: totals and interviews per day; every interview (date, candidate, board, language, score, indicative marks) with its full questions, answers, per-question scores and recordings to play; everyone who signed up with their details and when they gave consent. You can search, download people and all answers as CSV (opens in Excel, Hindi included), delete an interview, and make someone else an admin.

Privacy (India's DPDP Act 2023): people must tick the consent box (English + Hindi) before anything is stored; the time is saved with their account and shown on the Admin page. "My account → Delete my account and data" erases their account, interviews and recordings. Add a short privacy policy page before you open the site to the public. Interviews done offline without signing in stay only in that browser.

## Deploy to Netlify
Push to GitHub → Netlify → Import from Git. `netlify.toml` already sets `npm run build`, publish `dist`, and functions `netlify/functions`. Add the variables above and redeploy.

## How the BPSC rooms use the transcripts
- `src/lib/bpsc70.js` holds the questions as candidates recalled them, tagged with board, seat (Chairman / Member 1–3), topic and language. Many are chat-style Hinglish or notes, so they are not read out as they are.
- `src/lib/bpsc70_clean.js` has 356 of them rewritten as proper English and Devanagari Hindi. Only these are asked in the rooms. Notes, fragments that depend on the previous question, and questions about that candidate's own background are left out.
- **Offline:** each room follows the recorded rhythm. The Chairman asks about 40%, then Members 1–3 in turn. Questions come mostly from that board, with about 25–40% made personal from the candidate's details. Questions that were about another candidate's own background are left out.
- **Online AI:** the AI gets about 14 real questions from the chosen board and seat as style examples. It writes new questions in that style and doesn't copy them.
- Real questions show an "asked at BPSC 70th" tag in the room.

The transcripts come from *BPSC Concept Wallah's* "70th BPSC Personal Interview Transcripts". Make sure you have their permission before shipping these questions in a paid product.

## How the report is made
1. **On the device (always available, offline):** `src/lib/report/analyze.js` reads each answer in English, Hindi or Hinglish. It checks for a stated view, reasons, an example or specific, balance, a way forward and an officer's lens, plus relevance to the question. It adds delivery measures: length, pace, fillers, and the pause before your first word. "About you" questions and situational questions use their own rubrics.
2. **AI board assessment (online, one click):** the AI scores the 7 qualities with evidence quoted from your answers, checks facts, and gives each question a score, the points you missed and a stronger-answer outline. Its scores replace the on-device estimates where available.
3. **Indicative marks** map the overall score into 35–80% of the maximum, the band boards actually use. They are a guide, not a prediction.

## Project layout
```
src/three/BoardRoom3D.js   3D room, figures, camera director (Three.js, no downloaded assets)
src/three/rooms.js          room themes + board line-ups
src/components/Room.jsx     immersive interview screen
src/lib/engine.js           interview loop, voices, mic level
src/lib/interviewer.js      question planning (UPSC + BPSC rooms), AI client
src/lib/bpsc70.js           real BPSC questions + board profiles
src/lib/report/analyze.js   report engine (offline analysis + AI merge)
src/components/Report.jsx   report screen
src/lib/api/supabase.js     cloud data layer (accounts, sync, mentor, admin)
src/lib/cloud.js            sign-in state, uploading interviews (with retry when back online)
src/components/Account.jsx  sign-in / sign-up / consent / password reset
src/components/Admin.jsx    admin page (people, interviews, recordings, CSV)
netlify/functions/          interviewer, transcribe, delete-account
supabase/                   schema + seeds
```
