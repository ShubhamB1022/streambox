// A tiny JSON-file "database" so you can learn without installing a DB server.
// Shape: { users: [{ id, email, name, passwordHash }], lists: { [userId]: [titleId, ...] } }
// Limitation: every request reads/writes the whole file, so it only suits one server
// instance and small data. docs/LEARNING.md explains how to swap this for PostgreSQL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'db.json');

export function loadDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    saveDb({ users: [], lists: {} });
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

export function saveDb(data) {
  // Write to a temp file then rename, so a crash mid-write can't corrupt the database.
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_PATH);
}
