import { Router } from 'express';
import { catalog, ROWS, summary } from '../catalog.js';
import { requireAuth } from '../auth.js';

const router = Router();

// GET /api/titles?q=sintel  -> search by title or genre
router.get('/', (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const items = q
    ? catalog.filter((t) => t.title.toLowerCase().includes(q) || t.genres.some((g) => g.toLowerCase().includes(q)))
    : catalog;
  res.json(items.map(summary));
});

// GET /api/titles/home  -> everything the home page needs in one request
// (declared before '/:id' so "home" isn't treated as an id)
router.get('/home', (req, res) => {
  res.json({
    featured: summary(catalog.find((t) => t.featured) ?? catalog[0]),
    rows: ROWS.map((r) => ({
      key: r.key,
      title: r.title,
      items: catalog.filter((t) => t.rows.includes(r.key)).map(summary),
    })),
  });
});

// GET /api/titles/:id  -> details for one title
router.get('/:id', (req, res) => {
  const title = catalog.find((t) => t.id === req.params.id);
  if (!title) return res.status(404).json({ error: 'Title not found' });
  res.json(summary(title));
});

// GET /api/titles/:id/play  -> the video URL, only for logged-in users
router.get('/:id/play', requireAuth, (req, res) => {
  const title = catalog.find((t) => t.id === req.params.id);
  if (!title) return res.status(404).json({ error: 'Title not found' });
  res.json({ videoUrl: title.video });
});

export default router;
