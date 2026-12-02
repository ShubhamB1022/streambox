// Admin dashboard API. router.use(requireAdmin) means EVERY route below checks, on the
// server, that the caller is logged in and listed in ADMIN_EMAILS.
import { Router } from 'express';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { loadDb, saveDb, UPLOAD_DIR } from '../db.js';
import { requireAdmin, isAdminEmail } from '../auth.js';
import { findTitle, viewCounts } from '../content.js';

const router = Router();
router.use(requireAdmin);

export const MATURITY = ['All', '7+', '13+', '16+', '18+'];
const COLOR_PAIRS = [['#1d3557', '#e63946'], ['#2a9d8f', '#264653'], ['#6d597a', '#355070'], ['#d00000', '#370617'], ['#0077b6', '#03045e'], ['#8338ec', '#3a0ca3']];

const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

// Only http(s) links or our own image folders. This blocks "javascript:" URLs, which
// would otherwise run code when the browser loads them.
function isSafeUrl(value, { allowLocal = false } = {}) {
  if (allowLocal && /^\/(uploads|images)\/[\w.-]+$/.test(value)) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

// Checks and cleans a movie sent by the admin form. Returns { value } or { errors }.
function validateTitle(body, categories) {
  const errors = {};
  const str = (k, max, { required = true } = {}) => {
    const v = String(body?.[k] ?? '').trim();
    if (required && !v) errors[k] = 'Required';
    else if (v.length > max) errors[k] = `At most ${max} characters`;
    return v;
  };
  const url = (k, opts = {}) => {
    const v = str(k, 500, { required: Boolean(opts.required) });
    if (v && !isSafeUrl(v, opts)) errors[k] = 'Must be an http(s) link' + (opts.allowLocal ? ' or an uploaded image' : '');
    return v || null;
  };

  const value = {
    title: str('title', 120),
    synopsis: str('synopsis', 1000),
    duration: str('duration', 20),
    language: str('language', 40),
    maturity: str('maturity', 4),
    video: url('video', { required: true }),
    trailer: url('trailer'),
    poster: url('poster', { allowLocal: true }),
    backdrop: url('backdrop', { allowLocal: true }),
    featured: body?.featured === true,
    director: str('director', 80, { required: false }) || null,
  };

  const cast = (Array.isArray(body?.cast) ? body.cast : String(body?.cast ?? '').split(','))
    .map((c) => String(c).trim()).filter(Boolean);
  if (cast.length > 20 || cast.some((c) => c.length > 60)) errors.cast = 'Up to 20 names, each up to 60 characters';
  value.cast = [...new Set(cast)];

  const year = Number(body?.year);
  if (!Number.isInteger(year) || year < 1888 || year > new Date().getFullYear() + 2) errors.year = 'Enter a valid year';
  value.year = year;

  const rating = Number(body?.rating);
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) errors.rating = 'Between 0 and 10';
  value.rating = Math.round(rating * 10) / 10;

  if (!MATURITY.includes(value.maturity)) errors.maturity = `One of ${MATURITY.join(', ')}`;

  const genres = (Array.isArray(body?.genres) ? body.genres : String(body?.genres ?? '').split(','))
    .map((g) => String(g).trim()).filter(Boolean);
  if (!genres.length || genres.length > 6 || genres.some((g) => g.length > 30)) errors.genres = '1 to 6 genres, each up to 30 characters';
  value.genres = [...new Set(genres)];

  const keys = categories.map((c) => c.key);
  const chosen = Array.isArray(body?.categories) ? body.categories.map(String) : [];
  if (chosen.some((k) => !keys.includes(k))) errors.categories = 'Unknown category';
  value.categories = [...new Set(chosen)];

  return Object.keys(errors).length ? { errors } : { value };
}

const badRequest = (res, errors) => res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

// ---------- Overview ----------

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  const db = loadDb();
  const views = viewCounts(db);
  const activity = [];
  for (const [userId, perUser] of Object.entries(db.progress)) {
    const user = db.users.find((u) => u.id === userId);
    for (const [titleId, p] of Object.entries(perUser)) {
      const title = findTitle(db, titleId);
      if (user && title) activity.push({ user: user.name, title: title.title, titleId, percent: Math.round((p.position / p.duration) * 100), updatedAt: p.updatedAt });
    }
  }
  activity.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const records = Object.values(db.progress).flatMap((perUser) => Object.values(perUser));
  const genreViews = {};
  for (const [id, n] of Object.entries(views)) {
    for (const g of findTitle(db, id)?.genres ?? []) genreViews[g] = (genreViews[g] ?? 0) + n;
  }
  res.json({
    titles: db.titles.length,
    users: db.users.length,
    plays: Object.values(views).reduce((a, b) => a + b, 0),
    featured: db.titles.filter((t) => t.featured).length,
    categories: db.categories.length,
    playsThisWeek: records.filter((p) => Date.parse(p.updatedAt) >= weekAgo).length,
    // Only accounts created after sign-up dates were recorded can be counted here.
    newUsersThisWeek: db.users.filter((u) => u.createdAt && Date.parse(u.createdAt) >= weekAgo).length,
    completionRate: records.length ? Math.round((records.filter((p) => p.completed).length / records.length) * 100) : 0,
    topTitles: Object.entries(views)
      .sort(([, a], [, b]) => b - a).slice(0, 5)
      .map(([id, plays]) => ({ id, title: findTitle(db, id)?.title ?? id, plays })),
    topGenres: Object.entries(genreViews)
      .sort(([, a], [, b]) => b - a).slice(0, 5)
      .map(([genre, plays]) => ({ genre, plays })),
    recentActivity: activity.slice(0, 10),
  });
});

// ---------- Movies ----------

// GET /api/admin/titles  -> full records, including video URLs
router.get('/titles', (req, res) => {
  const db = loadDb();
  const views = viewCounts(db);
  res.json([...db.titles]
    .sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt))
    .map((t) => ({ ...t, plays: views[t.id] ?? 0 })));
});

router.get('/titles/:id', (req, res) => {
  const title = findTitle(loadDb(), req.params.id);
  if (!title) return res.status(404).json({ error: 'Title not found' });
  res.json(title);
});

// POST /api/admin/titles  -> add a movie
router.post('/titles', (req, res) => {
  const db = loadDb();
  const { value, errors } = validateTitle(req.body, db.categories);
  if (errors) return badRequest(res, errors);
  let id = slugify(value.title) || 'title';
  for (let n = 2; findTitle(db, id); n++) id = `${slugify(value.title)}-${n}`;
  const title = { id, ...value, colors: COLOR_PAIRS[db.titles.length % COLOR_PAIRS.length], addedAt: new Date().toISOString() };
  db.titles.push(title);
  saveDb(db);
  res.status(201).json(title);
});

// PUT /api/admin/titles/:id  -> edit a movie (id, colours and added date are kept)
router.put('/titles/:id', (req, res) => {
  const db = loadDb();
  const existing = findTitle(db, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Title not found' });
  const { value, errors } = validateTitle(req.body, db.categories);
  if (errors) return badRequest(res, errors);
  Object.assign(existing, value);
  saveDb(db);
  removeUnusedUploads(db);
  res.json(existing);
});

// PATCH /api/admin/titles/:id/featured  { featured: true|false }
router.patch('/titles/:id/featured', (req, res) => {
  const db = loadDb();
  const title = findTitle(db, req.params.id);
  if (!title) return res.status(404).json({ error: 'Title not found' });
  if (typeof req.body?.featured !== 'boolean') return res.status(400).json({ error: 'featured must be true or false' });
  title.featured = req.body.featured;
  saveDb(db);
  res.json(title);
});

// DELETE /api/admin/titles/:id  -> also removes it from every My List and progress record
router.delete('/titles/:id', (req, res) => {
  const db = loadDb();
  const before = db.titles.length;
  db.titles = db.titles.filter((t) => t.id !== req.params.id);
  if (db.titles.length === before) return res.status(404).json({ error: 'Title not found' });
  for (const userId of Object.keys(db.lists)) db.lists[userId] = db.lists[userId].filter((id) => id !== req.params.id);
  for (const perUser of Object.values(db.progress)) delete perUser[req.params.id];
  saveDb(db);
  removeUnusedUploads(db);
  res.status(204).end();
});

// ---------- Categories (homepage rows) ----------

router.get('/categories', (req, res) => {
  const db = loadDb();
  res.json(db.categories.map((c) => ({ ...c, count: db.titles.filter((t) => t.categories.includes(c.key)).length })));
});

const categoryTitle = (body) => {
  const title = String(body?.title ?? '').trim();
  return title && title.length <= 40 ? title : null;
};

router.post('/categories', (req, res) => {
  const title = categoryTitle(req.body);
  if (!title) return res.status(400).json({ error: 'Category name is required (max 40 characters)' });
  const db = loadDb();
  const key = slugify(title);
  if (!key || db.categories.some((c) => c.key === key || c.title.toLowerCase() === title.toLowerCase())) {
    return res.status(409).json({ error: 'That category already exists' });
  }
  const category = { key, title };
  db.categories.push(category);
  saveDb(db);
  res.status(201).json(category);
});

// Renaming keeps the key, so movies stay in the category.
router.put('/categories/:key', (req, res) => {
  const title = categoryTitle(req.body);
  if (!title) return res.status(400).json({ error: 'Category name is required (max 40 characters)' });
  const db = loadDb();
  const category = db.categories.find((c) => c.key === req.params.key);
  if (!category) return res.status(404).json({ error: 'Category not found' });
  category.title = title;
  saveDb(db);
  res.json(category);
});

// Deleting a category removes the row; the movies themselves stay.
router.delete('/categories/:key', (req, res) => {
  const db = loadDb();
  if (!db.categories.some((c) => c.key === req.params.key)) return res.status(404).json({ error: 'Category not found' });
  db.categories = db.categories.filter((c) => c.key !== req.params.key);
  for (const t of db.titles) t.categories = t.categories.filter((k) => k !== req.params.key);
  saveDb(db);
  res.status(204).end();
});

// ---------- Image uploads ----------

// The browser sends the raw image bytes with their type (e.g. image/png). We check the
// file's first bytes ("magic numbers") as well, so a renamed non-image is rejected.
const SIGNATURES = {
  'image/jpeg': { ext: 'jpg', ok: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', ok: (b) => b.subarray(0, 4).toString('hex') === '89504e47' },
  'image/webp': { ext: 'webp', ok: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
};

// POST /api/admin/uploads  (body = the image file, max 5 MB) -> { url }
router.post('/uploads', express.raw({ type: Object.keys(SIGNATURES), limit: '5mb' }), (req, res) => {
  const kind = SIGNATURES[req.headers['content-type']];
  if (!kind || !Buffer.isBuffer(req.body) || !req.body.length || !kind.ok(req.body)) {
    return res.status(400).json({ error: 'Upload a JPEG, PNG or WebP image' });
  }
  const size = imageSize(req.body);
  if (!size) return res.status(400).json({ error: 'That image file looks damaged. Try saving it again or use another image.' });
  if (Math.min(size.width, size.height) < MIN_IMAGE_SIDE || Math.max(size.width, size.height) > MAX_IMAGE_SIDE) {
    return res.status(400).json({ error: `Image is ${size.width}×${size.height}px. Use between ${MIN_IMAGE_SIDE} and ${MAX_IMAGE_SIDE}px on each side.` });
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}.${kind.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), req.body);
  res.status(201).json({ url: `/uploads/${name}`, width: size.width, height: size.height });
});

const MIN_IMAGE_SIDE = 150;
const MAX_IMAGE_SIDE = 8000;

// Reads an image's width and height from its header bytes (PNG, JPEG, WebP).
// Returns null when the header can't be read, which also catches broken files.
function imageSize(b) {
  try {
    if (b.subarray(0, 4).toString('hex') === '89504e47') return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      // JPEG: walk the segments until a "start of frame" marker, which holds the size.
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        }
        i += 2 + b.readUInt16BE(i + 2);
      }
      return null;
    }
    const chunk = b.subarray(12, 16).toString();
    if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') { const bits = b.readUInt32LE(21); return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }; }
    if (chunk === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  } catch {
    // fall through: unreadable header
  }
  return null;
}

// Deletes uploaded images no movie uses any more (replaced or deleted posters), so the
// disk doesn't fill up. Files from the last hour are kept: an admin may have just
// uploaded one into a form they haven't saved yet.
function removeUnusedUploads(db) {
  if (!fs.existsSync(UPLOAD_DIR)) return;
  const used = new Set(db.titles.flatMap((t) => [t.poster, t.backdrop]).filter(Boolean).map((u) => path.basename(u)));
  const hourAgo = Date.now() - 60 * 60 * 1000;
  for (const file of fs.readdirSync(UPLOAD_DIR)) {
    const full = path.join(UPLOAD_DIR, file);
    if (!used.has(file) && fs.statSync(full).mtimeMs < hourAgo) fs.rmSync(full, { force: true });
  }
}

// ---------- Users ----------

// GET /api/admin/users  -> accounts, without password hashes
router.get('/users', (req, res) => {
  const db = loadDb();
  res.json(db.users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    createdAt: u.createdAt ?? null,
    isAdmin: isAdminEmail(u.email),
    isYou: u.id === req.userId,
    watched: Object.keys(db.progress[u.id] ?? {}).length,
    listCount: (db.lists[u.id] ?? []).length,
  })).sort((a, b) => Date.parse(b.createdAt ?? 0) - Date.parse(a.createdAt ?? 0)));
});

// POST /api/admin/users/:id/logout  -> sign that user out of every device
router.post('/users/:id/logout', (req, res) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  saveDb(db);
  res.status(204).end();
});

// DELETE /api/admin/users/:id  -> delete an account and its list and history.
// Admins can't delete themselves or other admins (remove them from ADMIN_EMAILS first).
router.delete('/users/:id', (req, res) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.id === req.userId) return res.status(400).json({ error: "You can't delete your own account here" });
  if (isAdminEmail(user.email)) return res.status(400).json({ error: 'Admins can only be deleted after removing them from ADMIN_EMAILS' });
  db.users = db.users.filter((u) => u.id !== user.id);
  delete db.lists[user.id];
  delete db.progress[user.id];
  saveDb(db);
  res.status(204).end();
});

export default router;
