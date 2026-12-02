# PostgreSQL in StreamBox

StreamBox stores its data in **PostgreSQL** when the `DATABASE_URL` environment variable is set. Without it, it falls back to the JSON file (`server/data/db.json`), which is handy for local development with zero setup.

| Problem with the JSON file | With PostgreSQL |
|---|---|
| Render's free disk is wiped on every deploy and restart: accounts, My Lists, watch progress, admin edits and uploaded posters disappear | The database lives outside the web server, so deploys and restarts don't touch it |
| Every request reads and rewrites the whole file | Each request reads or changes only the rows it needs |
| Two writes at the same moment can overwrite each other | Transactions and constraints keep data consistent |
| Only one server can run | Several servers can share one database |

## How the code is organised

```
server/src/store/
├── index.js      picks the backend once at start-up: DATABASE_URL set → postgres.js, else json.js
├── json.js       the JSON-file backend
└── postgres.js   the PostgreSQL backend: schema migrations + SQL queries
```

Both backends export the **same functions** (`findUserByEmail`, `saveProgress`, `getCatalog`, …), so the routes simply call `store.something()` and don't know which one is in use. This is the **repository pattern**: storage details are hidden behind a small interface. The catalog logic (search, recommendations, rows) lives in `content.js` as plain functions shared by both.

The API's URLs and responses are identical in both modes, so the React app, the video player and the progress-saving calls didn't change at all.

## Schema

Created automatically by **migration 1** the first time the server starts with an empty database. Migrations are numbered, run once each inside a transaction, and are recorded in `schema_migrations`.

| Table | Holds | Notes |
|---|---|---|
| `users` | accounts | `email` UNIQUE (stops duplicate sign-ups even at the same instant); `token_version` revokes sessions; `password_hash` only (bcrypt) |
| `categories` | homepage rows | `seq` keeps their order |
| `titles` | movies | `genres`, `cast_names`, `colors` are PostgreSQL arrays; CHECK constraints on rating (0–10) and maturity |
| `title_categories` | which movie is in which row | many-to-many; `position` keeps the order |
| `my_list` | saved titles per user | primary key (user, title): no duplicates |
| `watch_progress` | Continue Watching + history | one row per user and title, updated in place ("upsert"); index on `updated_at` |
| `uploads` | admin-uploaded posters/backdrops | stored as bytes (`BYTEA`), so they survive deploys too |

Foreign keys use `ON DELETE CASCADE`: deleting a user or a movie automatically removes the related list entries, progress and category links. The seed catalog is inserted **once**, together with migration 1, so a movie an admin deletes never comes back.

Every query uses `$1, $2…` placeholders, never string building, so user input can't change a query (no SQL injection).

## Importing an existing JSON database

```bash
cd server
npm run import-json -- --dry-run          # shows what would be copied, saves nothing
npm run import-json                       # copies data/db.json (+ data/uploads) into PostgreSQL
npm run import-json -- path/to/db.json    # a different file
```

- The JSON file is only **read**, never changed.
- Everything is copied in **one transaction**: all of it, or nothing.
- Rows that already exist in PostgreSQL are **left alone**, so running it twice is safe and newer data is never overwritten. Only `--update-catalog` lets movie and category details from the file replace the database's copies.
- Accounts keep their passwords (the bcrypt hashes are copied as they are).

**About the old live data on Render:** it lives in a JSON file on Render's temporary disk, and the code running there has no export feature. Every deploy starts on a fresh disk, so that data can't be carried over. After the switch, live accounts start fresh; from then on, deploys and restarts keep everything.

## Turning it on (Render)

1. Render → your `streambox` service → **Environment** → add `DATABASE_URL` = your connection string (from neon.tech) → **Save**.
2. Deploy the latest code (`git push`). In the deploy logs, look for `Database migration 1 applied` (first time only) and `storage: postgres`.

If the database can't be reached at start-up, the server stops with a clear message instead of running half-working, and Render keeps the previous version online.

## Testing it locally

All PostgreSQL tests were run against a temporary local PostgreSQL, never against the real database, because tests create fake users and activity. To try StreamBox on your Neon database from your laptop, put `DATABASE_URL` in `server/.env` and run `npm run dev`. Anything you do then goes into the real database.
