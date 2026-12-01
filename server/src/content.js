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
