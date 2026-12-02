// "My List": each user's saved titles. Every route here requires login.
import { Router } from 'express';
import store from '../store/index.js';
import { summary, byId } from '../content.js';
import { requireAuth } from '../auth.js';

const router = Router();
router.use(requireAuth);

async function listTitles(userId) {
  const [{ titles }, ids] = await Promise.all([store.getCatalog(), store.getListIds(userId)]);
  return ids.map((id) => byId(titles, id)).filter(Boolean).map(summary);
}

// GET /api/my-list
router.get('/', async (req, res) => {
  res.json(await listTitles(req.userId));
});

// POST /api/my-list/:id  -> add a title
router.post('/:id', async (req, res) => {
  if (!(await store.getTitle(req.params.id))) return res.status(404).json({ error: 'Title not found' });
  await store.addToList(req.userId, req.params.id);
  res.status(201).json(await listTitles(req.userId));
});

// DELETE /api/my-list/:id  -> remove a title
router.delete('/:id', async (req, res) => {
  await store.removeFromList(req.userId, req.params.id);
  res.json(await listTitles(req.userId));
});

export default router;
