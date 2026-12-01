// "My List": each user's saved titles. Every route here requires login.
import { Router } from 'express';
import { loadDb, saveDb } from '../db.js';
import { summary, findTitle } from '../content.js';
import { requireAuth } from '../auth.js';

const router = Router();
router.use(requireAuth);

const toTitles = (db, ids) => ids.map((id) => findTitle(db, id)).filter(Boolean).map(summary);

// GET /api/my-list
router.get('/', (req, res) => {
  const db = loadDb();
  res.json(toTitles(db, db.lists[req.userId] ?? []));
});

// POST /api/my-list/:id  -> add a title
router.post('/:id', (req, res) => {
  const db = loadDb();
  if (!findTitle(db, req.params.id)) return res.status(404).json({ error: 'Title not found' });
  const list = (db.lists[req.userId] ??= []);
  if (!list.includes(req.params.id)) list.unshift(req.params.id);
  saveDb(db);
  res.status(201).json(toTitles(db, list));
});

// DELETE /api/my-list/:id  -> remove a title
router.delete('/:id', (req, res) => {
  const db = loadDb();
  db.lists[req.userId] = (db.lists[req.userId] ?? []).filter((id) => id !== req.params.id);
  saveDb(db);
  res.json(toTitles(db, db.lists[req.userId]));
});

export default router;
