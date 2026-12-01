// Entry point of the backend.
// In development it only serves the JSON API (Vite serves the React app).
// In production it ALSO serves the built React app, so one server = one deployment.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import titleRoutes from './routes/titles.js';
import listRoutes from './routes/list.js';

const app = express();
app.use(express.json()); // parse JSON request bodies into req.body

// ---- API routes ----
app.get('/api/health', (req, res) => res.json({ ok: true })); // used by hosting platforms to check the app is alive
app.use('/api/auth', authRoutes);
app.use('/api/titles', titleRoutes);
app.use('/api/my-list', listRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---- Serve the React build (production) ----
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  // Single Page App fallback: any unknown GET returns index.html and React Router takes over.
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// ---- Central error handler (Express 5 forwards errors from async handlers here) ----
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`StreamBox API listening on http://localhost:${PORT}`));
