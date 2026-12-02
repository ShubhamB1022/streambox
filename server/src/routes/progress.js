// Playback progress ("Continue Watching"). Every route is per logged-in user: the
// user id comes from the verified token, never from the request, so nobody can read
// or change another viewer's progress.
import { Router } from 'express';
import { loadDb, saveDb } from '../db.js';
import { requireAuth } from '../auth.js';
import { findTitle, continueWatching, withPercent } from '../content.js';

const router = Router();
router.use(requireAuth);

const MAX_DURATION = 24 * 60 * 60; // 24 hours, in seconds

// GET /api/progress  -> the viewer's Continue Watching list
router.get('/', (req, res) => {
  res.json(continueWatching(loadDb(), req.userId));
});

// GET /api/progress/history  -> everything the viewer has watched (finished or not),
// most recent first. Read-only: used by the Account page's "Viewing activity".
router.get('/history', (req, res) => {
  const db = loadDb();
  const mine = db.progress[req.userId] ?? {};
  res.json(Object.entries(mine)
    .map(([id, p]) => {
      const t = findTitle(db, id);
      return t && { id, title: t.title, poster: t.poster, colors: t.colors, updatedAt: p.updatedAt, ...withPercent(p) };
    })
    .filter(Boolean)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)));
});

// PUT /api/progress/:id  { position, duration }  (seconds) -> save where the viewer is
router.put('/:id', (req, res) => {
  const position = Number(req.body?.position);
  const duration = Number(req.body?.duration);
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_DURATION ||
      !Number.isFinite(position) || position < 0 || position > duration + 5) {
    return res.status(400).json({ error: 'position and duration must be valid numbers of seconds' });
  }
  const db = loadDb();
  if (!findTitle(db, req.params.id)) return res.status(404).json({ error: 'Title not found' });

  const record = {
    position: Math.min(Math.round(position * 10) / 10, duration),
    duration: Math.round(duration * 10) / 10,
    completed: position >= duration * 0.95, // finished: leaves Continue Watching, next play starts at 0
    updatedAt: new Date().toISOString(),
  };
  (db.progress[req.userId] ??= {})[req.params.id] = record;
  saveDb(db);
  res.json(withPercent(record));
});

// DELETE /api/progress/:id  -> remove from Continue Watching
router.delete('/:id', (req, res) => {
  const db = loadDb();
  if (db.progress[req.userId]) {
    delete db.progress[req.userId][req.params.id];
    saveDb(db);
  }
  res.status(204).end();
});

export default router;
