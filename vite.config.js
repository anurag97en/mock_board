import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

// `npm run build`   → normal build for Netlify (dist/)
// `npm run preview:single` → one self-contained HTML file (for quick previews/sharing)
// `npm run dev`     → also serves /api/* from netlify/functions, like Netlify does, so the AI
//                     interviewer and fast Whisper transcription work locally. Keys come from
//                     .env.local (e.g. GROQ_API_KEY=...) and stay on this computer's server side.
const FUNCTIONS = new Set(['interviewer', 'transcribe', 'delete-account']);

function localFunctions(env) {
  return {
    name: 'local-netlify-functions',
    configureServer(server) {
      // Server-only settings: never VITE_-prefixed, so they are not sent to the browser.
      for (const [k, v] of Object.entries(env)) if (!k.startsWith('VITE_') && process.env[k] === undefined) process.env[k] = v;
      if (process.env.ALLOW_ANONYMOUS === undefined) process.env.ALLOW_ANONYMOUS = '1'; // no accounts when running locally
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/(?:api|\.netlify\/functions)\/([a-z-]+)/);
        if (!m || !FUNCTIONS.has(m[1])) return next();
        try {
          const mod = await import(pathToFileURL(path.resolve('netlify/functions', `${m[1]}.mjs`)).href);
          const hasBody = !['GET', 'HEAD'].includes(req.method);
          const request = new Request(`http://localhost${req.url}`, {
            method: req.method, headers: req.headers,
            ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
          });
          const response = await mod.default(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          res.statusCode = 500; res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: String(e?.message || e) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), localFunctions(loadEnv(mode, process.cwd(), '')), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: mode === 'single' ? { outDir: 'dist-single', emptyOutDir: true } : {},
}));
