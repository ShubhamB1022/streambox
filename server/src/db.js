// A tiny JSON-file "database" so you can learn without installing a DB server.
// Shape:
// {
//   users:      [{ id, email, name, passwordHash }],
//   lists:      { [userId]: [titleId, ...] },                       // My List
//   titles:     [{ id, title, synopsis, year, ..., video, poster }], // the catalog (admin-editable)
//   categories: [{ key, title }],                                   // homepage rows the admin manages
//   progress:   { [userId]: { [titleId]: { position, duration, completed, updatedAt } } }
// }
// Limitation: every request reads/writes the whole file, so it only suits one server
// instance and small data. docs/LEARNING.md explains how to swap this for PostgreSQL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedCategories, seedTitles } from './catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'db.json');

// Uploaded posters/backdrops live next to the database file, so a persistent disk
// (DB_PATH on a mounted volume) keeps both.
export const UPLOAD_DIR = path.join(path.dirname(DB_PATH), 'uploads');

// Adds any section an older database file doesn't have yet. Existing data is never
// changed, so a db.json from the first version of StreamBox keeps working.
function upgrade(db) {
  let changed = false;
  if (!Array.isArray(db.users)) { db.users = []; changed = true; }
  if (!db.lists || typeof db.lists !== 'object') { db.lists = {}; changed = true; }
  if (!Array.isArray(db.categories)) { db.categories = structuredClone(seedCategories); changed = true; }
  if (!Array.isArray(db.titles)) { db.titles = structuredClone(seedTitles); changed = true; }
  if (!db.progress || typeof db.progress !== 'object') { db.progress = {}; changed = true; }

  // v3: director and cast. Fill them in only where a title has no value yet, from the
  // verified seed data; titles the admin added or edited keep what they have.
  for (const t of db.titles) {
    const seed = seedTitles.find((s) => s.id === t.id);
    if (t.director === undefined) { t.director = seed?.director ?? null; changed = true; }
    if (t.cast === undefined) { t.cast = seed?.cast ? [...seed.cast] : []; changed = true; }
    // Correct a wrong runtime from the original seed (Elephants Dream runs 9 minutes),
    // but only if it still has the old seed value, so an admin's own edit is never overwritten.
    if (t.id === 'elephants-dream' && t.duration === '11m') { t.duration = '9m'; changed = true; }
  }
  return changed;
}

export function loadDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    saveDb({});
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  if (upgrade(db)) saveDb(db);
  return db;
}

export function saveDb(data) {
  // Write to a temp file then rename, so a crash mid-write can't corrupt the database.
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_PATH);
}
