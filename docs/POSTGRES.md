# Moving StreamBox to PostgreSQL: design and migration plan

**Status: designed, not built yet.** Building it needs a PostgreSQL connection string (see "What you need to provide").

## Why move

| Problem today (JSON file) | With PostgreSQL |
|---|---|
| Render's free disk is wiped on every deploy and restart: accounts, My Lists, watch progress, admin edits and uploaded posters disappear | The database lives outside the web server, so restarts and deploys don't touch it |
| Every request reads and rewrites the whole file | Each request reads or changes only the rows it needs, using indexes |
| Two writes at the same moment can overwrite each other | Transactions and constraints keep data consistent |
| Only one server can run | Several servers can share one database |

## Schema

```sql
CREATE TABLE users (
  id             UUID PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,              -- stored lower-case
  name           TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  password_hash  TEXT NOT NULL,
  avatar         TEXT NOT NULL DEFAULT 'blue',
  token_version  INTEGER NOT NULL DEFAULT 0,        -- bumped to revoke all sessions
  created_at     TIMESTAMPTZ                        -- NULL for accounts made before it was recorded
);

CREATE TABLE categories (
  key   TEXT PRIMARY KEY,
  title TEXT NOT NULL UNIQUE
);

CREATE TABLE titles (
  id         TEXT PRIMARY KEY,                      -- the URL slug, e.g. 'tears-of-steel'
  title      TEXT NOT NULL,
  synopsis   TEXT NOT NULL,
  year       SMALLINT NOT NULL,
  duration   TEXT NOT NULL,
  maturity   TEXT NOT NULL CHECK (maturity IN ('All','7+','13+','16+','18+')),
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
  added_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE title_categories (                     -- many-to-many: a title in several rows
  title_id     TEXT REFERENCES titles(id) ON DELETE CASCADE,
  category_key TEXT REFERENCES categories(key) ON DELETE CASCADE,
  PRIMARY KEY (title_id, category_key)
);

CREATE TABLE my_list (
  user_id  UUID REFERENCES users(id) ON DELETE CASCADE,
  title_id TEXT REFERENCES titles(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, title_id)
);

CREATE TABLE watch_progress (                       -- Continue Watching + history
  user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
  title_id   TEXT REFERENCES titles(id) ON DELETE CASCADE,
  position   REAL NOT NULL,
  duration   REAL NOT NULL,
  completed  BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, title_id)
);
CREATE INDEX watch_progress_recent ON watch_progress (updated_at DESC); -- trending, admin activity

CREATE TABLE uploads (                              -- admin posters/backdrops, so they survive deploys too
  name       TEXT PRIMARY KEY,                      -- '<uuid>.jpg'
  mime       TEXT NOT NULL,
  data       BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now());
```

`ON DELETE CASCADE` replaces the manual clean-up code: deleting a title or user automatically removes its list entries and progress.

## How the code changes

- A new `server/src/store/` layer with one function per operation (`findUserByEmail`, `saveProgress`, `listContinueWatching`, …). The routes call these instead of `loadDb()`/`saveDb()`.
- Two implementations: **JSON** (today's behaviour, used when `DATABASE_URL` is not set, so local development keeps working with no setup) and **PostgreSQL** (used when `DATABASE_URL` is set).
- API URLs and response shapes stay the same, so the React app needs no changes. The player and the progress-saving calls are untouched.
- Only one new dependency: `pg`, the standard PostgreSQL driver.

## Migration strategy (nothing is deleted)

1. **Create the tables:** on start-up the server applies any missing numbered migrations, recorded in `schema_migrations`.
2. **Import:** `npm run migrate:import -- path/to/db.json` copies users, lists, progress, titles, categories and uploaded images into PostgreSQL in **one transaction**: either everything is copied or nothing is. It uses `INSERT … ON CONFLICT DO NOTHING`, so running it twice is safe and never overwrites rows already in PostgreSQL. The JSON file is only read, never changed.
3. **Verify:** the script prints row counts from both sides, and they must match.
4. **Switch:** set `DATABASE_URL` on Render. The JSON file stays as a backup.

**About the current live data:** the live site's database file is on Render's temporary disk. It is erased on every deploy, so to keep the live accounts the import has to run *on Render, before the switch*. Render's free plan has no shell, so the import would run as a one-time step during the deploy that adds PostgreSQL.

## What you need to provide

1. A free PostgreSQL database. [Neon](https://neon.tech) is recommended: its free tier doesn't expire. Create a project and copy the **connection string** (it starts with `postgresql://`).
2. In Render → `streambox` → **Environment**, add `DATABASE_URL` with that string.

Never paste the connection string into chat or commit it to Git: it contains the database password.
