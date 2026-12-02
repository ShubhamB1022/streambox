// Storage backend #2: PostgreSQL. Used when DATABASE_URL is set (e.g. a Neon database).
// Same functions, arguments and results as json.js.
//
// SQL safety: every value goes in through $1, $2, ... placeholders, never by building
// SQL strings, so user input can't change a query (no SQL injection).
import pg from 'pg';
import { seedCategories, seedTitles } from '../catalog.js';

export const kind = 'postgres';

// Hosted databases (Neon) use "sslmode=require"; the pg driver treats that as full
// certificate verification already. Saying so explicitly keeps that behaviour and
// silences the driver's warning about a future change in meaning.
const connectionString = (process.env.DATABASE_URL ?? '').replace(/sslmode=(require|prefer|verify-ca)\b/, 'sslmode=verify-full');
const pool = new pg.Pool({ connectionString, max: 5, idleTimeoutMillis: 30_000 });
pool.on('error', (err) => console.error('PostgreSQL pool error:', err.message));

const q = (text, params) => pool.query(text, params);

// Runs fn(client) inside one transaction: all of its changes happen, or none do.
async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ---------- Schema migrations ----------
// Each migration runs once, in order, recorded in schema_migrations. Never edit a
// migration that has already run on a real database: add a new one instead.
const MIGRATIONS = [
  {
    version: 1,
    sql: `
      CREATE TABLE users (
        id            UUID PRIMARY KEY,
        email         TEXT NOT NULL UNIQUE,
        name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
        password_hash TEXT NOT NULL,
        avatar        TEXT NOT NULL DEFAULT 'blue',
        token_version INTEGER NOT NULL DEFAULT 0,
        created_at    TIMESTAMPTZ
      );
      CREATE TABLE categories (
        key   TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        seq   BIGSERIAL
      );
      CREATE UNIQUE INDEX categories_title_lower ON categories (lower(title));
      CREATE TABLE titles (
        id         TEXT PRIMARY KEY,
        title      TEXT NOT NULL,
        synopsis   TEXT NOT NULL,
        year       SMALLINT NOT NULL,
        duration   TEXT NOT NULL,
        maturity   TEXT NOT NULL CHECK (maturity IN ('All', '7+', '13+', '16+', '18+')),
        language   TEXT NOT NULL,
        rating     NUMERIC(3,1) NOT NULL CHECK (rating BETWEEN 0 AND 10),
        genres     TEXT[] NOT NULL,
        cast_names TEXT[] NOT NULL DEFAULT '{}',
        director   TEXT,
        video      TEXT NOT NULL,
        trailer    TEXT,
        poster     TEXT,
        backdrop   TEXT,
        colors     TEXT[] NOT NULL,
        featured   BOOLEAN NOT NULL DEFAULT false,
        added_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
        seq        BIGSERIAL
      );
      CREATE TABLE title_categories (
        title_id     TEXT REFERENCES titles(id) ON DELETE CASCADE,
        category_key TEXT REFERENCES categories(key) ON DELETE CASCADE,
        position     SMALLINT NOT NULL DEFAULT 0,
        PRIMARY KEY (title_id, category_key)
      );
      CREATE TABLE my_list (
        user_id  UUID REFERENCES users(id) ON DELETE CASCADE,
        title_id TEXT REFERENCES titles(id) ON DELETE CASCADE,
        added_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
        PRIMARY KEY (user_id, title_id)
      );
      CREATE TABLE watch_progress (
        user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
        title_id   TEXT REFERENCES titles(id) ON DELETE CASCADE,
        position   DOUBLE PRECISION NOT NULL,
        duration   DOUBLE PRECISION NOT NULL,
        completed  BOOLEAN NOT NULL DEFAULT false,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, title_id)
      );
      CREATE INDEX watch_progress_recent ON watch_progress (updated_at DESC);
      CREATE TABLE uploads (
        name       TEXT PRIMARY KEY,
        mime       TEXT NOT NULL,
        data       BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );`,
    // The starter catalog, inserted exactly once, when the tables are first created.
    after: async (client) => {
      for (const c of seedCategories) await client.query('INSERT INTO categories (key, title) VALUES ($1, $2)', [c.key, c.title]);
      for (const t of seedTitles) await insertTitleRow(client, t);
    },
  },
];

export async function init() {
  await q('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  for (const m of MIGRATIONS) {
    await transaction(async (client) => {
      // A lock so two servers starting at once don't both run the same migration.
      await client.query('SELECT pg_advisory_xact_lock(424242)');
      const done = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [m.version]);
      if (done.rowCount) return;
      await client.query(m.sql);
      if (m.after) await m.after(client);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [m.version]);
      console.log(`Database migration ${m.version} applied`);
    });
  }
}
export async function close() {
  await pool.end();
}

// ---------- Row <-> object conversion (snake_case columns, camelCase objects) ----------
const toUser = (r) => r && {
  id: r.id,
  email: r.email,
  name: r.name,
  passwordHash: r.password_hash,
  avatar: r.avatar,
  tokenVersion: r.token_version,
  createdAt: r.created_at ? r.created_at.toISOString() : null,
};

const TITLE_SELECT = `
  SELECT t.*, COALESCE(array_agg(tc.category_key ORDER BY tc.position) FILTER (WHERE tc.category_key IS NOT NULL), '{}') AS categories
  FROM titles t LEFT JOIN title_categories tc ON tc.title_id = t.id`;

const toTitle = (r) => r && {
  id: r.id,
  title: r.title,
  synopsis: r.synopsis,
  year: r.year,
  duration: r.duration,
  maturity: r.maturity,
  language: r.language,
  rating: Number(r.rating),
  genres: r.genres,
  cast: r.cast_names,
  director: r.director,
  video: r.video,
  trailer: r.trailer,
  poster: r.poster,
  backdrop: r.backdrop,
  colors: r.colors,
  featured: r.featured,
  addedAt: r.added_at.toISOString(),
  categories: r.categories,
};

const toProgress = (r) => ({ position: r.position, duration: r.duration, completed: r.completed, updatedAt: r.updated_at.toISOString() });

async function insertTitleRow(client, t) {
  await client.query(
    `INSERT INTO titles (id, title, synopsis, year, duration, maturity, language, rating, genres, cast_names, director, video, trailer, poster, backdrop, colors, featured, added_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [t.id, t.title, t.synopsis, t.year, t.duration, t.maturity, t.language, t.rating, t.genres, t.cast ?? [], t.director ?? null,
     t.video, t.trailer ?? null, t.poster ?? null, t.backdrop ?? null, t.colors, Boolean(t.featured), t.addedAt ?? new Date().toISOString()],
  );
  await setTitleCategories(client, t.id, t.categories ?? []);
}

async function setTitleCategories(client, titleId, keys) {
  await client.query('DELETE FROM title_categories WHERE title_id = $1', [titleId]);
  for (const [i, key] of keys.entries()) {
    await client.query('INSERT INTO title_categories (title_id, category_key, position) VALUES ($1, $2, $3)', [titleId, key, i]);
  }
}

// ---------- Users ----------
export async function findUserById(id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null; // not a UUID: can't exist (and avoids a type error)
  return toUser((await q('SELECT * FROM users WHERE id = $1', [id])).rows[0]) ?? null;
}
export async function findUserByEmail(email) {
  return toUser((await q('SELECT * FROM users WHERE email = $1', [email])).rows[0]) ?? null;
}
// The UNIQUE constraint on email makes this safe even for simultaneous sign-ups.
export async function createUser(u) {
  const r = await q(
    `INSERT INTO users (id, email, name, password_hash, avatar, token_version, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (email) DO NOTHING`,
    [u.id, u.email, u.name, u.passwordHash, u.avatar, u.tokenVersion ?? 0, u.createdAt],
  );
  return r.rowCount === 1;
}
const USER_COLUMNS = { name: 'name', avatar: 'avatar', passwordHash: 'password_hash' };
export async function updateUser(id, fields) {
  const entries = Object.entries(fields).filter(([k]) => USER_COLUMNS[k]);
  if (!entries.length) return findUserById(id);
  const sets = entries.map(([k], i) => `${USER_COLUMNS[k]} = $${i + 2}`).join(', '); // column names come from our own list, not from input
  return toUser((await q(`UPDATE users SET ${sets} WHERE id = $1 RETURNING *`, [id, ...entries.map(([, v]) => v)])).rows[0]) ?? null;
}
export async function bumpTokenVersion(id) {
  return toUser((await q('UPDATE users SET token_version = token_version + 1 WHERE id = $1 RETURNING *', [id])).rows[0]) ?? null;
}
// New password + revoke every existing session, in one statement.
export async function changePassword(id, passwordHash) {
  return toUser((await q('UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1 RETURNING *', [id, passwordHash])).rows[0]) ?? null;
}
export async function listUsersWithActivity() {
  const { rows } = await q(`
    SELECT u.*,
      (SELECT count(*)::int FROM watch_progress w WHERE w.user_id = u.id) AS watched,
      (SELECT count(*)::int FROM my_list m WHERE m.user_id = u.id) AS list_count
    FROM users u`);
  return rows.map((r) => ({ ...toUser(r), watched: r.watched, listCount: r.list_count }));
}
export async function deleteUser(id) {
  await q('DELETE FROM users WHERE id = $1', [id]); // ON DELETE CASCADE removes their list and progress
}

// ---------- Catalog ----------
export async function getCatalog() {
  const [titles, categories] = await Promise.all([
    q(`${TITLE_SELECT} GROUP BY t.id ORDER BY t.seq`),
    q('SELECT key, title FROM categories ORDER BY seq'),
  ]);
  return { titles: titles.rows.map(toTitle), categories: categories.rows };
}
export async function getTitle(id) {
  return toTitle((await q(`${TITLE_SELECT} WHERE t.id = $1 GROUP BY t.id`, [id])).rows[0]) ?? null;
}
export async function insertTitle(title) {
  return transaction(async (client) => {
    let id = title.id;
    for (let n = 2; (await client.query('SELECT 1 FROM titles WHERE id = $1', [id])).rowCount; n++) id = `${title.id}-${n}`;
    await insertTitleRow(client, { ...title, id });
    return toTitle((await client.query(`${TITLE_SELECT} WHERE t.id = $1 GROUP BY t.id`, [id])).rows[0]);
  });
}
const TITLE_COLUMNS = {
  title: 'title', synopsis: 'synopsis', year: 'year', duration: 'duration', maturity: 'maturity', language: 'language',
  rating: 'rating', genres: 'genres', cast: 'cast_names', director: 'director', video: 'video', trailer: 'trailer',
  poster: 'poster', backdrop: 'backdrop', featured: 'featured',
};
export async function updateTitle(id, fields) {
  return transaction(async (client) => {
    const entries = Object.entries(fields).filter(([k]) => TITLE_COLUMNS[k]);
    if (entries.length) {
      const sets = entries.map(([k], i) => `${TITLE_COLUMNS[k]} = $${i + 2}`).join(', ');
      const r = await client.query(`UPDATE titles SET ${sets} WHERE id = $1`, [id, ...entries.map(([, v]) => v)]);
      if (!r.rowCount) return null;
    } else if (!(await client.query('SELECT 1 FROM titles WHERE id = $1', [id])).rowCount) {
      return null;
    }
    if (fields.categories) await setTitleCategories(client, id, fields.categories);
    return toTitle((await client.query(`${TITLE_SELECT} WHERE t.id = $1 GROUP BY t.id`, [id])).rows[0]);
  });
}
export async function deleteTitle(id) {
  return (await q('DELETE FROM titles WHERE id = $1', [id])).rowCount === 1; // cascades to lists and progress
}
export async function insertCategory(category) {
  const r = await q('INSERT INTO categories (key, title) VALUES ($1, $2) ON CONFLICT DO NOTHING', [category.key, category.title]);
  return r.rowCount === 1;
}
export async function renameCategory(key, title) {
  return (await q('UPDATE categories SET title = $2 WHERE key = $1 RETURNING key, title', [key, title])).rows[0] ?? null;
}
export async function deleteCategory(key) {
  return (await q('DELETE FROM categories WHERE key = $1', [key])).rowCount === 1; // cascades to title_categories
}

// ---------- My List ----------
export async function getListIds(userId) {
  return (await q('SELECT title_id FROM my_list WHERE user_id = $1 ORDER BY added_at DESC', [userId])).rows.map((r) => r.title_id);
}
export async function addToList(userId, titleId) {
  await q('INSERT INTO my_list (user_id, title_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, titleId]);
}
export async function removeFromList(userId, titleId) {
  await q('DELETE FROM my_list WHERE user_id = $1 AND title_id = $2', [userId, titleId]);
}

// ---------- Watch progress ----------
export async function getProgress(userId) {
  const { rows } = await q('SELECT * FROM watch_progress WHERE user_id = $1', [userId]);
  return Object.fromEntries(rows.map((r) => [r.title_id, toProgress(r)]));
}
// "Upsert": insert, or update the existing row for this viewer and title.
export async function saveProgress(userId, titleId, p) {
  await q(
    `INSERT INTO watch_progress (user_id, title_id, position, duration, completed, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (user_id, title_id) DO UPDATE
       SET position = EXCLUDED.position, duration = EXCLUDED.duration, completed = EXCLUDED.completed, updated_at = EXCLUDED.updated_at`,
    [userId, titleId, p.position, p.duration, p.completed, p.updatedAt],
  );
}
export async function deleteProgress(userId, titleId) {
  await q('DELETE FROM watch_progress WHERE user_id = $1 AND title_id = $2', [userId, titleId]);
}
export async function viewCounts(sinceMs = 0) {
  const { rows } = await q('SELECT title_id, count(*)::int AS n FROM watch_progress WHERE updated_at >= $1 GROUP BY title_id', [new Date(sinceMs)]);
  return Object.fromEntries(rows.map((r) => [r.title_id, r.n]));
}
export async function activityStats(sinceMs) {
  const since = new Date(sinceMs);
  const { rows: [r] } = await q(`
    SELECT
      (SELECT count(*)::int FROM users) AS users,
      (SELECT count(*)::int FROM users WHERE created_at >= $1) AS new_users,
      count(*)::int AS records,
      (count(*) FILTER (WHERE completed))::int AS completed,
      (count(*) FILTER (WHERE updated_at >= $1))::int AS recent_records
    FROM watch_progress`, [since]);
  return { users: r.users, newUsers: r.new_users, records: r.records, completed: r.completed, recentRecords: r.recent_records };
}
export async function recentActivity(limit) {
  const { rows } = await q(`
    SELECT u.name AS user, t.title, t.id AS title_id, w.position, w.duration, w.updated_at
    FROM watch_progress w JOIN users u ON u.id = w.user_id JOIN titles t ON t.id = w.title_id
    ORDER BY w.updated_at DESC LIMIT $1`, [limit]);
  return rows.map((r) => ({ user: r.user, title: r.title, titleId: r.title_id, percent: Math.round((r.position / r.duration) * 100), updatedAt: r.updated_at.toISOString() }));
}

// ---------- Uploaded images (stored in the database, so they survive deploys) ----------
export async function saveUpload(name, mime, data) {
  await q('INSERT INTO uploads (name, mime, data) VALUES ($1, $2, $3)', [name, mime, data]);
}
export async function getUpload(name) {
  const r = (await q('SELECT mime, data FROM uploads WHERE name = $1', [name])).rows[0];
  return r ? { mime: r.mime, data: r.data } : null;
}
export async function removeUnusedUploads() {
  await q(`
    DELETE FROM uploads u
    WHERE u.created_at < now() - interval '1 hour'
      AND NOT EXISTS (SELECT 1 FROM titles t WHERE t.poster = '/uploads/' || u.name OR t.backdrop = '/uploads/' || u.name)`);
}
