// Storage backend #1: the JSON file (server/data/db.json). Used when DATABASE_URL is
// not set, e.g. for local development with zero setup. Every function has the same
// name, arguments and results as in postgres.js, so the routes don't care which is used.
import fs from 'node:fs';
import path from 'node:path';
import { loadDb, saveDb, UPLOAD_DIR } from '../db.js';

export const kind = 'json';

export async function init() {
  loadDb(); // creates the file / adds missing sections on first use
}
export async function close() {}

// ---------- Users ----------
export async function findUserById(id) {
  return loadDb().users.find((u) => u.id === id) ?? null;
}
export async function findUserByEmail(email) {
  return loadDb().users.find((u) => u.email === email) ?? null;
}
// Returns false if the email is taken. Load → check → save runs without any await in
// between, so two sign-ups at the same moment can't overwrite each other.
export async function createUser(user) {
  const db = loadDb();
  if (db.users.some((u) => u.email === user.email)) return false;
  db.users.push(user);
  db.lists[user.id] = [];
  saveDb(db);
  return true;
}
// fields: any of { name, avatar, passwordHash }
export async function updateUser(id, fields) {
  const db = loadDb();
  const user = db.users.find((u) => u.id === id);
  if (!user) return null;
  Object.assign(user, fields);
  saveDb(db);
  return user;
}
export async function bumpTokenVersion(id) {
  const db = loadDb();
  const user = db.users.find((u) => u.id === id);
  if (!user) return null;
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  saveDb(db);
  return user;
}
// New password + revoke every existing session, in one save.
export async function changePassword(id, passwordHash) {
  const db = loadDb();
  const user = db.users.find((u) => u.id === id);
  if (!user) return null;
  user.passwordHash = passwordHash;
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  saveDb(db);
  return user;
}
export async function listUsersWithActivity() {
  const db = loadDb();
  return db.users.map((u) => ({
    ...u,
    watched: Object.keys(db.progress[u.id] ?? {}).length,
    listCount: (db.lists[u.id] ?? []).length,
  }));
}
export async function deleteUser(id) {
  const db = loadDb();
  db.users = db.users.filter((u) => u.id !== id);
  delete db.lists[id];
  delete db.progress[id];
  saveDb(db);
}

// ---------- Catalog ----------
export async function getCatalog() {
  const db = loadDb();
  return { titles: db.titles, categories: db.categories };
}
export async function getTitle(id) {
  return loadDb().titles.find((t) => t.id === id) ?? null;
}
// Picks a free id from the wished one ("my-film", "my-film-2", ...) and saves.
export async function insertTitle(title) {
  const db = loadDb();
  let id = title.id;
  for (let n = 2; db.titles.some((t) => t.id === id); n++) id = `${title.id}-${n}`;
  const saved = { ...title, id };
  db.titles.push(saved);
  saveDb(db);
  return saved;
}
export async function updateTitle(id, fields) {
  const db = loadDb();
  const title = db.titles.find((t) => t.id === id);
  if (!title) return null;
  Object.assign(title, fields);
  saveDb(db);
  return title;
}
// Also removes it from every My List and progress record.
export async function deleteTitle(id) {
  const db = loadDb();
  const before = db.titles.length;
  db.titles = db.titles.filter((t) => t.id !== id);
  if (db.titles.length === before) return false;
  for (const userId of Object.keys(db.lists)) db.lists[userId] = db.lists[userId].filter((t) => t !== id);
  for (const perUser of Object.values(db.progress)) delete perUser[id];
  saveDb(db);
  return true;
}
export async function insertCategory(category) {
  const db = loadDb();
  if (db.categories.some((c) => c.key === category.key || c.title.toLowerCase() === category.title.toLowerCase())) return false;
  db.categories.push(category);
  saveDb(db);
  return true;
}
export async function renameCategory(key, title) {
  const db = loadDb();
  const category = db.categories.find((c) => c.key === key);
  if (!category) return null;
  category.title = title;
  saveDb(db);
  return category;
}
// Removes the row; the movies stay.
export async function deleteCategory(key) {
  const db = loadDb();
  if (!db.categories.some((c) => c.key === key)) return false;
  db.categories = db.categories.filter((c) => c.key !== key);
  for (const t of db.titles) t.categories = t.categories.filter((k) => k !== key);
  saveDb(db);
  return true;
}

// ---------- My List ----------
export async function getListIds(userId) {
  return loadDb().lists[userId] ?? [];
}
export async function addToList(userId, titleId) {
  const db = loadDb();
  const list = (db.lists[userId] ??= []);
  if (!list.includes(titleId)) list.unshift(titleId);
  saveDb(db);
}
export async function removeFromList(userId, titleId) {
  const db = loadDb();
  db.lists[userId] = (db.lists[userId] ?? []).filter((id) => id !== titleId);
  saveDb(db);
}

// ---------- Watch progress ----------
export async function getProgress(userId) {
  return loadDb().progress[userId] ?? {};
}
export async function saveProgress(userId, titleId, record) {
  const db = loadDb();
  (db.progress[userId] ??= {})[titleId] = record;
  saveDb(db);
}
export async function deleteProgress(userId, titleId) {
  const db = loadDb();
  if (db.progress[userId]?.[titleId]) {
    delete db.progress[userId][titleId];
    saveDb(db);
  }
}
// How many different viewers played each title (optionally since a time).
export async function viewCounts(sinceMs = 0) {
  const counts = {};
  for (const perUser of Object.values(loadDb().progress)) {
    for (const [titleId, p] of Object.entries(perUser)) {
      if (Date.parse(p.updatedAt) >= sinceMs) counts[titleId] = (counts[titleId] ?? 0) + 1;
    }
  }
  return counts;
}
// Numbers for the admin dashboard.
export async function activityStats(sinceMs) {
  const db = loadDb();
  const records = Object.values(db.progress).flatMap((perUser) => Object.values(perUser));
  return {
    users: db.users.length,
    newUsers: db.users.filter((u) => u.createdAt && Date.parse(u.createdAt) >= sinceMs).length,
    records: records.length,
    completed: records.filter((p) => p.completed).length,
    recentRecords: records.filter((p) => Date.parse(p.updatedAt) >= sinceMs).length,
  };
}
export async function recentActivity(limit) {
  const db = loadDb();
  const out = [];
  for (const [userId, perUser] of Object.entries(db.progress)) {
    const user = db.users.find((u) => u.id === userId);
    for (const [titleId, p] of Object.entries(perUser)) {
      const title = db.titles.find((t) => t.id === titleId);
      if (user && title) out.push({ user: user.name, title: title.title, titleId, percent: Math.round((p.position / p.duration) * 100), updatedAt: p.updatedAt });
    }
  }
  return out.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, limit);
}

// ---------- Uploaded images (files next to the database) ----------
export async function saveUpload(name, mime, data) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), data);
}
export async function getUpload(name) {
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) return null;
  const ext = path.extname(name).slice(1);
  return { mime: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] ?? 'application/octet-stream', data: fs.readFileSync(file) };
}
// Deletes uploads no title uses any more. Files from the last hour are kept: an admin
// may have just uploaded one into a form they haven't saved yet.
export async function removeUnusedUploads() {
  if (!fs.existsSync(UPLOAD_DIR)) return;
  const used = new Set(loadDb().titles.flatMap((t) => [t.poster, t.backdrop]).filter(Boolean).map((u) => path.basename(u)));
  const hourAgo = Date.now() - 60 * 60 * 1000;
  for (const file of fs.readdirSync(UPLOAD_DIR)) {
    const full = path.join(UPLOAD_DIR, file);
    if (!used.has(file) && fs.statSync(full).mtimeMs < hourAgo) fs.rmSync(full, { force: true });
  }
}
