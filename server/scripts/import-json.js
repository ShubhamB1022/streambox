// Copies a StreamBox JSON database (db.json + its uploads folder) into PostgreSQL.
//
//   npm run import-json -- [path/to/db.json] [--dry-run] [--update-catalog]
//
// Safety rules:
// - The JSON file and uploads are only READ, never changed.
// - Everything is copied in ONE transaction: either all of it lands, or nothing does.
// - Rows that already exist in PostgreSQL are left alone (INSERT ... ON CONFLICT DO
//   NOTHING), so running it twice is harmless and live data is never overwritten.
// - Exception, only with --update-catalog: movie and category details from the JSON
//   file replace the ones in PostgreSQL (useful if you edited the catalog locally).
// - --dry-run does everything, prints the counts, then rolls back: nothing is saved.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const updateCatalog = args.includes('--update-catalog');
const file = path.resolve(args.find((a) => !a.startsWith('--')) ?? process.env.DB_PATH ?? 'data/db.json');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Put it in server/.env first.');
  process.exit(1);
}
if (!fs.existsSync(file)) {
  console.error(`No JSON database at ${file}`);
  process.exit(1);
}

// Create/upgrade the tables first (same code the server runs at start-up).
const store = await import('../src/store/postgres.js');
await store.init();

const db = JSON.parse(fs.readFileSync(file, 'utf8'));
const uploadsDir = path.join(path.dirname(file), 'uploads');
const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s));
const connectionString = process.env.DATABASE_URL.replace(/sslmode=(require|prefer|verify-ca)\b/, 'sslmode=verify-full');
const client = new pg.Client({ connectionString });
await client.connect();

const added = { users: 0, categories: 0, titles: 0, titlesUpdated: 0, listItems: 0, progress: 0, uploads: 0 };
const skipped = [];
const inserted = (r) => r.rowCount === 1;

try {
  await client.query('BEGIN');

  for (const c of db.categories ?? []) {
    const r = await client.query('INSERT INTO categories (key, title) VALUES ($1, $2) ON CONFLICT DO NOTHING', [c.key, c.title]);
    if (inserted(r)) added.categories++;
    else if (updateCatalog) await client.query('UPDATE categories SET title = $2 WHERE key = $1', [c.key, c.title]);
  }

  const categoryKeys = new Set((await client.query('SELECT key FROM categories')).rows.map((r) => r.key));
  for (const t of db.titles ?? []) {
    const values = [t.id, t.title, t.synopsis, t.year, t.duration, t.maturity, t.language, t.rating, t.genres, t.cast ?? [], t.director ?? null,
      t.video, t.trailer ?? null, t.poster ?? null, t.backdrop ?? null, t.colors ?? ['#333333', '#111111'], Boolean(t.featured), t.addedAt ?? new Date().toISOString()];
    const r = await client.query(
      `INSERT INTO titles (id, title, synopsis, year, duration, maturity, language, rating, genres, cast_names, director, video, trailer, poster, backdrop, colors, featured, added_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (id) DO NOTHING`, values);
    if (inserted(r)) added.titles++;
    else if (updateCatalog) {
      await client.query(
        `UPDATE titles SET title=$2, synopsis=$3, year=$4, duration=$5, maturity=$6, language=$7, rating=$8, genres=$9, cast_names=$10,
           director=$11, video=$12, trailer=$13, poster=$14, backdrop=$15, colors=$16, featured=$17 WHERE id = $1`, values.slice(0, 17));
      added.titlesUpdated++;
    } else continue; // existing title kept as it is, including its categories
    await client.query('DELETE FROM title_categories WHERE title_id = $1', [t.id]);
    for (const [i, key] of (t.categories ?? []).filter((k) => categoryKeys.has(k)).entries()) {
      await client.query('INSERT INTO title_categories (title_id, category_key, position) VALUES ($1, $2, $3)', [t.id, key, i]);
    }
  }

  const titleIds = new Set((await client.query('SELECT id FROM titles')).rows.map((r) => r.id));
  const userIds = new Set();
  for (const u of db.users ?? []) {
    if (!isUuid(u.id)) { skipped.push(`user ${u.email}: id is not a UUID`); continue; }
    const r = await client.query(
      `INSERT INTO users (id, email, name, password_hash, avatar, token_version, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
      [u.id, String(u.email).toLowerCase(), String(u.name).slice(0, 40) || 'Viewer', u.passwordHash, u.avatar ?? 'blue', u.tokenVersion ?? 0, u.createdAt ?? null]);
    if (inserted(r)) added.users++;
    else skipped.push(`user ${u.email}: already in PostgreSQL (kept as is)`);
    userIds.add(u.id);
  }
  const existingUsers = new Set((await client.query('SELECT id::text FROM users')).rows.map((r) => r.id));

  for (const [userId, ids] of Object.entries(db.lists ?? {})) {
    if (!existingUsers.has(userId)) continue;
    // Oldest first, so the newest item ends up first, as in the app.
    for (const [i, titleId] of [...ids].reverse().entries()) {
      if (!titleIds.has(titleId)) continue;
      const r = await client.query(
        `INSERT INTO my_list (user_id, title_id, added_at) VALUES ($1, $2, now() - make_interval(secs => $3)) ON CONFLICT DO NOTHING`,
        [userId, titleId, ids.length - i]);
      if (inserted(r)) added.listItems++;
    }
  }

  for (const [userId, perUser] of Object.entries(db.progress ?? {})) {
    if (!existingUsers.has(userId)) continue;
    for (const [titleId, p] of Object.entries(perUser)) {
      if (!titleIds.has(titleId)) continue;
      const r = await client.query(
        `INSERT INTO watch_progress (user_id, title_id, position, duration, completed, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
        [userId, titleId, p.position, p.duration, Boolean(p.completed), p.updatedAt]);
      if (inserted(r)) added.progress++;
    }
  }

  if (fs.existsSync(uploadsDir)) {
    const types = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
    for (const name of fs.readdirSync(uploadsDir)) {
      const mime = types[path.extname(name).slice(1)];
      if (!mime) continue;
      const r = await client.query('INSERT INTO uploads (name, mime, data) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [name, mime, fs.readFileSync(path.join(uploadsDir, name))]);
      if (inserted(r)) added.uploads++;
    }
  }

  if (dryRun) {
    await client.query('ROLLBACK');
    console.log('DRY RUN: nothing was saved. This is what would be added:');
  } else {
    await client.query('COMMIT');
    console.log('Import finished. Added:');
  }
  console.table(added);
  if (skipped.length) console.log('Skipped:\n  ' + skipped.join('\n  '));
  const counts = (await client.query(`SELECT (SELECT count(*) FROM users)::int users, (SELECT count(*) FROM titles)::int titles,
    (SELECT count(*) FROM my_list)::int list_items, (SELECT count(*) FROM watch_progress)::int progress, (SELECT count(*) FROM uploads)::int uploads`)).rows[0];
  console.log('PostgreSQL now holds:', counts);
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Import failed, nothing was changed:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
  await store.close();
}
