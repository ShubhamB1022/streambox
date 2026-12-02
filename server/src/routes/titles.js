import { Router } from 'express';
import { loadDb } from '../db.js';
import { requireAuth, optionalAuth } from '../auth.js';
import { summary, findTitle, viewCounts, continueWatching, similarTitles, isInProgress, withPercent, recommendations, searchTitles } from '../content.js';

const router = Router();
const ROW_SIZE = 12;
const DAY = 24 * 60 * 60 * 1000;

// GET /api/titles?q=sintel  -> search by title, genre or language
router.get('/', (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const { titles } = loadDb();
  const items = q
    ? titles.filter((t) =>
        t.title.toLowerCase().includes(q) ||
        t.language.toLowerCase().includes(q) ||
        t.genres.some((g) => g.toLowerCase().includes(q)))
    : titles;
  res.json(items.map(summary));
});

// GET /api/titles/search?q=&genre=&language=&decade=&sort=&page=&limit=
// The Search page's endpoint: filters, sorting (relevance | rating | newest | title),
// pagination, and "facets" (the values each filter can take).
// The older GET /api/titles?q= above stays as it was, for compatibility.
const SORTS = ['relevance', 'rating', 'newest', 'title'];
router.get('/search', (req, res) => {
  const str = (k, max = 60) => String(req.query[k] ?? '').trim().slice(0, max);
  const int = (k, def, min, max) => {
    const n = Number.parseInt(req.query[k], 10);
    return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : def;
  };
  const sort = SORTS.includes(req.query.sort) ? req.query.sort : 'relevance';
  res.json(searchTitles(loadDb(), {
    q: str('q', 100),
    genre: str('genre'),
    language: str('language'),
    decade: /^\d{4}s$/.test(req.query.decade ?? '') ? req.query.decade : '',
    sort,
    page: int('page', 1, 1, 1000),
    limit: int('limit', 24, 1, 48),
  }));
});

// GET /api/titles/home  -> everything the home page needs in one request.
// Logged-in viewers also get their Continue Watching row.
// (declared before '/:id' so "home" isn't treated as an id)
router.get('/home', optionalAuth, (req, res) => {
  const db = loadDb();
  const all = db.titles;
  const newest = [...all].sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
  const topRated = [...all].sort((a, b) => b.rating - a.rating);

  // Popular = most viewers ever. Trending = most viewers in the last 7 days, topped up
  // with the newest titles while the site has little viewing activity.
  const allViews = viewCounts(db);
  const weekViews = viewCounts(db, Date.now() - 7 * DAY);
  const popular = [...all].sort((a, b) => (allViews[b.id] ?? 0) - (allViews[a.id] ?? 0) || b.rating - a.rating);
  const watchedThisWeek = all.filter((t) => weekViews[t.id]).sort((a, b) => weekViews[b.id] - weekViews[a.id]);
  const trending = [...watchedThisWeek, ...newest.filter((t) => !weekViews[t.id])];

  const featured = all.filter((t) => t.featured);
  const heroes = (featured.length ? featured : topRated.slice(0, 1)).map(summary);

  const rows = [
    { key: 'trending', title: 'Trending Now', items: trending },
    { key: 'popular', title: 'Popular on StreamBox', items: popular },
    { key: 'top-rated', title: 'Top Rated', items: topRated },
    { key: 'recent', title: 'Recently Added', items: newest },
    ...db.categories.map((c) => ({
      key: `category-${c.key}`,
      title: c.title,
      items: all.filter((t) => t.categories.includes(c.key)),
    })),
  ].map((r) => ({ ...r, items: r.items.slice(0, ROW_SIZE).map(summary) }));

  // "Top 10": the 10 most watched titles, shown with big rank numbers. Only once the
  // site has real viewing activity, so the ranking is never made up.
  const top10 = popular.filter((t) => allViews[t.id]).slice(0, 10).map(summary);

  res.json({
    featured: heroes[0] ?? null, // kept for older clients
    heroes,
    continueWatching: req.userId ? continueWatching(db, req.userId) : [],
    recommended: req.userId ? recommendations(db, req.userId) : [],
    top10: top10.length >= 3 ? top10 : [],
    rows: rows.filter((r) => r.items.length),
  });
});

// GET /api/titles/:id  -> details, similar titles, and (when logged in) the viewer's
// My List status and saved position.
router.get('/:id', optionalAuth, (req, res) => {
  const db = loadDb();
  const title = findTitle(db, req.params.id);
  if (!title) return res.status(404).json({ error: 'Title not found' });
  const saved = req.userId ? db.progress[req.userId]?.[title.id] : null;
  res.json({
    ...summary(title),
    similar: similarTitles(db, title),
    inMyList: req.userId ? (db.lists[req.userId] ?? []).includes(title.id) : false,
    progress: isInProgress(saved) ? withPercent(saved) : null,
  });
});

// GET /api/titles/:id/play  -> the video URL plus where to resume, only for logged-in users
router.get('/:id/play', requireAuth, (req, res) => {
  const db = loadDb();
  const title = findTitle(db, req.params.id);
  if (!title) return res.status(404).json({ error: 'Title not found' });
  const saved = db.progress[req.userId]?.[title.id];
  res.json({ videoUrl: title.video, startAt: isInProgress(saved) ? saved.position : 0 });
});

export default router;
