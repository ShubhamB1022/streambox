// Helpers for reading the catalog and viewing activity out of the database.

// What we send in lists and details: everything except the video URL, which is only
// handed out to logged-in viewers by GET /api/titles/:id/play.
export const summary = ({ video, ...rest }) => rest;

export const findTitle = (db, id) => db.titles.find((t) => t.id === id);

// A title counts as "in progress" (Continue Watching) once a viewer passed the first
// few seconds and hasn't reached the end (completed is set at 95%).
export const isInProgress = (p) => Boolean(p) && !p.completed && p.position >= 5;

export const withPercent = (p) => ({
  position: p.position,
  duration: p.duration,
  completed: p.completed,
  percent: p.duration ? Math.min(100, Math.round((p.position / p.duration) * 100)) : 0,
});

// How many different viewers played each title (optionally only since a given time).
// Every saved progress record is one viewer-title pair, so this needs no extra storage.
export function viewCounts(db, sinceMs = 0) {
  const counts = {};
  for (const perUser of Object.values(db.progress)) {
    for (const [titleId, p] of Object.entries(perUser)) {
      if (Date.parse(p.updatedAt) >= sinceMs) counts[titleId] = (counts[titleId] ?? 0) + 1;
    }
  }
  return counts;
}

// The viewer's partially watched titles, most recently watched first.
export function continueWatching(db, userId) {
  const mine = db.progress[userId] ?? {};
  return Object.entries(mine)
    .filter(([, p]) => isInProgress(p))
    .sort(([, a], [, b]) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map(([id, p]) => {
      const title = findTitle(db, id);
      return title && { ...summary(title), progress: withPercent(p) };
    })
    .filter(Boolean);
}

// "More Like This": titles sharing genres (worth 2) or categories (worth 1).
export function similarTitles(db, title, limit = 12) {
  const score = (t) =>
    t.genres.filter((g) => title.genres.includes(g)).length * 2 +
    t.categories.filter((c) => title.categories.includes(c)).length;
  return db.titles
    .filter((t) => t.id !== title.id)
    .map((t) => ({ t, s: score(t) }))
    .filter(({ s }) => s > 0)
    .sort((a, b) => b.s - a.s || b.t.rating - a.t.rating)
    .slice(0, limit)
    .map(({ t }) => summary(t));
}

// ---------- Recommendations ----------
// "Recommended For You", built from the viewer's own activity:
//  1. Each watched title adds weight to its genres and categories (finished titles
//     count fully, partly watched ones by how far the viewer got). My List adds a little.
//  2. Every unwatched title is scored by how well its genres/categories match those
//     weights, with the rating as a small bonus.
// Plain arithmetic, no machine learning: easy to explain, test and tune.
export function recommendations(db, userId, limit = 12) {
  const mine = db.progress[userId] ?? {};
  const listIds = db.lists[userId] ?? [];
  const genreWeight = {};
  const categoryWeight = {};
  const add = (title, w) => {
    for (const g of title.genres) genreWeight[g] = (genreWeight[g] ?? 0) + w;
    for (const c of title.categories) categoryWeight[c] = (categoryWeight[c] ?? 0) + w / 2;
  };
  for (const [id, p] of Object.entries(mine)) {
    const t = findTitle(db, id);
    if (t) add(t, p.completed ? 1 : Math.max(0.3, p.position / p.duration));
  }
  for (const id of listIds) {
    const t = findTitle(db, id);
    if (t) add(t, 0.5);
  }
  if (!Object.keys(genreWeight).length) return []; // no activity yet: no row

  const seen = new Set([...Object.keys(mine), ...listIds]);
  return db.titles
    .filter((t) => !seen.has(t.id))
    .map((t) => ({
      t,
      score: t.genres.reduce((s, g) => s + (genreWeight[g] ?? 0), 0) +
             t.categories.reduce((s, c) => s + (categoryWeight[c] ?? 0), 0) +
             t.rating / 20, // rating 0-10 adds at most 0.5: a tie-breaker, not the driver
    }))
    .filter(({ score }) => score > 0.5) // must share at least something with your taste
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ t }) => summary(t));
}

// ---------- Search ----------
const decadeOf = (year) => `${Math.floor(year / 10) * 10}s`;

// Filters + sorting + pagination for the Search page. All filters are optional.
// Returns facets (the values available for each filter) so the page can build its menus.
export function searchTitles(db, { q = '', genre = '', language = '', decade = '', sort = 'relevance', page = 1, limit = 24 }) {
  const query = q.trim().toLowerCase();
  const matchText = (t) =>
    !query ||
    t.title.toLowerCase().includes(query) ||
    t.genres.some((g) => g.toLowerCase().includes(query)) ||
    (t.director ?? '').toLowerCase().includes(query) ||
    (t.cast ?? []).some((c) => c.toLowerCase().includes(query));

  let items = db.titles.filter((t) =>
    matchText(t) &&
    (!genre || t.genres.includes(genre)) &&
    (!language || t.language === language) &&
    (!decade || decadeOf(t.year) === decade));

  // Relevance: titles whose name starts with the query first, then contains it, then other matches.
  const relevance = (t) => {
    const name = t.title.toLowerCase();
    return !query ? 0 : name.startsWith(query) ? 3 : name.includes(query) ? 2 : 1;
  };
  const sorters = {
    relevance: (a, b) => relevance(b) - relevance(a) || b.rating - a.rating,
    rating: (a, b) => b.rating - a.rating || a.title.localeCompare(b.title),
    newest: (a, b) => b.year - a.year || Date.parse(b.addedAt) - Date.parse(a.addedAt),
    title: (a, b) => a.title.localeCompare(b.title),
  };
  items = [...items].sort(sorters[sort] ?? sorters.relevance);

  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const uniqueSorted = (values) => [...new Set(values)].sort((a, b) => String(a).localeCompare(String(b)));
  return {
    items: items.slice(start, start + limit).map(summary),
    total,
    page,
    pages,
    facets: {
      genres: uniqueSorted(db.titles.flatMap((t) => t.genres)),
      languages: uniqueSorted(db.titles.map((t) => t.language)),
      decades: uniqueSorted(db.titles.map((t) => decadeOf(t.year))).reverse(),
    },
  };
}
