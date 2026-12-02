// Entry point of the backend.
// In development it only serves the JSON API (Vite serves the React app).
// In production it ALSO serves the built React app, so one server = one deployment.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import store from './store/index.js';
import authRoutes from './routes/auth.js';
import titleRoutes from './routes/titles.js';
import listRoutes from './routes/list.js';
import progressRoutes from './routes/progress.js';
import adminRoutes from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by'); // don't advertise the framework
// On Render (and most hosts) requests arrive through one proxy. Trusting it makes
// req.ip the visitor's real address, which the login rate limiter relies on.
app.set('trust proxy', 1);

// Basic security headers on every response.
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff', // browsers must trust our Content-Type (matters for uploads)
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN', // the site can't be embedded by other sites (clickjacking)
  });
  next();
});

app.use(express.json({ limit: '100kb' })); // parse JSON request bodies into req.body

// ---- API routes ----
app.get('/api/health', (req, res) => res.json({ ok: true })); // used by hosting platforms to check the app is alive
app.use('/api/auth', authRoutes);
app.use('/api/titles', titleRoutes);
app.use('/api/my-list', listRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---- Images ----
// /images = artwork shipped with the code; /uploads = posters uploaded by admins.
// fallthrough:false makes a missing image a real 404 instead of the React page.
const IMAGE_CACHE = { maxAge: '7d' };
app.use('/images', express.static(path.join(__dirname, '..', 'public', 'images'), { ...IMAGE_CACHE, fallthrough: false }));
// Uploads come from the store: files on disk (JSON mode) or the uploads table (PostgreSQL).
// Upload names are random ids we generated, so they never change: cache them for a week.
app.get('/uploads/:name', async (req, res) => {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(req.params.name)) return res.status(404).json({ error: 'Not found' });
  const file = await store.getUpload(req.params.name);
  if (!file) return res.status(404).json({ error: 'Not found' });
  res.set({ 'Content-Type': file.mime, 'Cache-Control': 'public, max-age=604800' }).send(file.data);
});

// ---- Serve the React build (production) ----
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  // Caching: Vite names built files after their content (index-CaSODbUH.js), so they can
  // be cached for a year; a new deploy produces new names. index.html must always be
  // re-checked, or visitors would keep loading an old version of the app.
  app.use(express.static(clientDist, {
    setHeaders(res, filePath) {
      res.set('Cache-Control', filePath.includes(`${path.sep}assets${path.sep}`)
        ? 'public, max-age=31536000, immutable'
        : 'no-cache');
    },
  }));
  // Single Page App fallback: any unknown GET returns index.html and React Router takes over.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// ---- Central error handler (Express 5 forwards errors from async handlers here) ----
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'File too large (max 5 MB)' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  if (err.status === 404) return res.status(404).json({ error: 'Not found' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Prepare the database (create/upgrade tables) BEFORE accepting requests. If that
// fails, stop: Render then keeps the previous version running instead of a broken one.
const PORT = process.env.PORT || 4000;
try {
  await store.init();
} catch (err) {
  // Connection failures can arrive as an AggregateError with an empty message; show
  // the first real cause (e.g. "ECONNREFUSED" or "password authentication failed").
  // The connection string itself is never printed, since it contains the password.
  const cause = err.errors?.[0] ?? err;
  console.error('Could not prepare the database:', cause.message || cause.code || String(cause));
  process.exit(1);
}
const server = app.listen(PORT, () => console.log(`StreamBox API listening on http://localhost:${PORT} (storage: ${store.kind})`));

// On shutdown (Render sends SIGTERM before replacing the server), finish open requests
// and close database connections cleanly.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => store.close().finally(() => process.exit(0))));
}
