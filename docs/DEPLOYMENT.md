# Deploying StreamBox

**Deploying** means running your server on a computer that's always on and reachable by a public URL. We deploy the whole app as **one service**: Express serves the API *and* the built React files, so there's one URL, one bill, and no CORS setup.

What happens on every deploy:

```
git push ──▶ GitHub ──▶ host pulls code ──▶ build:  npm ci + vite build (React → client/dist)
                                        └─▶ start:  node server/src/index.js  (listens on $PORT)
                                        └─▶ health: GET /api/health must return 200
```

## Step 1: put the code on GitHub

1. Create a free account at https://github.com and a new **empty** repository called `streambox` (no README, no .gitignore).
2. In a terminal inside the `streambox` folder:
   ```bash
   git init
   git add .
   git commit -m "StreamBox: first version"
   git branch -M main
   git remote add origin https://github.com/<your-username>/streambox.git
   git push -u origin main
   ```
   `.gitignore` keeps `node_modules`, the build output and your local database out of the repository.

## Step 2 (recommended): deploy on Render, free

1. Sign up at https://render.com with your GitHub account.
2. Click **New → Blueprint**, pick your `streambox` repository. Render reads `render.yaml` and sets up the build and start commands, the health check, and a random `JWT_SECRET`.
3. Click **Apply**. The first build takes 2 to 4 minutes; watch the logs.
4. Open the URL Render gives you (`https://streambox-xxxx.onrender.com`), sign up, and you're live.

From now on, every `git push` to `main` redeploys automatically. That's **continuous deployment**.

### Giving yourself admin access on the live site

1. On the live site, **sign up** with the email you want to be the admin.
2. In Render, open the `streambox` service → **Environment** → add `ADMIN_EMAILS` with that email (several: separate with commas) → **Save changes**. Render restarts the service.
3. Log in again: an **Admin** link appears in the navbar.

Admin rights come only from this setting, never from anything a user can type into the site.

### Keeping data between deploys: PostgreSQL

Without a database, every deploy on the free plan starts with an empty disk and live data is erased. With PostgreSQL it isn't:

1. Create a free PostgreSQL database, for example at [neon.tech](https://neon.tech), and copy its connection string.
2. Render → `streambox` → **Environment** → add `DATABASE_URL` with that string → **Save**.
3. Deploy. The logs should show `Database migration 1 applied` (first time) and `storage: postgres`.

Details, schema and importing old data: `docs/POSTGRES.md`. Keep the connection string secret: only in Render's settings and your local `server/.env`, never in Git.

**Free-tier caveats, and why they matter:**
- The service sleeps after ~15 minutes without traffic; the next visit takes ~30 to 60 seconds to wake it.
- **The disk is temporary.** Without `DATABASE_URL`, `server/data/db.json` (accounts, My Lists, watch progress, admin edits) and uploaded posters are wiped on every redeploy or restart. With PostgreSQL configured, everything (uploads included) lives in the database and survives. The CC-licensed artwork in `server/public/images` is part of the code, so it always survives.

## Option B: Docker (works on any host)

A container packages your app with its exact Node version and dependencies, so "works on my machine" means "works everywhere".

Install [Docker Desktop](https://www.docker.com/products/docker-desktop/), then:

```bash
docker build -t streambox .
docker run -p 4000:4000 -e JWT_SECRET=change-me-to-a-long-random-string -v streambox-data:/app/data streambox
```

Open http://localhost:4000. The `-v streambox-data:/app/data` volume keeps the database between container restarts.

The same image runs on Railway, Fly.io, Google Cloud Run, AWS (ECS/App Runner) or a VPS. On each, set `JWT_SECRET` as a secret and give `/app/data` a persistent volume (or use Postgres).

## Option C: Railway

1. https://railway.app → **New Project → Deploy from GitHub repo**.
2. Railway detects the `Dockerfile` and builds it.
3. In **Variables**, add `JWT_SECRET` (any long random string).
4. In **Settings → Networking**, click **Generate Domain**.
5. Optional: add a **Volume** mounted at `/app/data` so accounts survive redeploys.

## Generating a good JWT secret

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Never commit it to Git. It goes only in the host's environment-variable settings (or a local `.env` file, which `.gitignore` already excludes).

## When something goes wrong

| Symptom | Likely cause |
|---|---|
| Build fails with `vite: not found` | Dev dependencies skipped; the client install needs `--include=dev` (already in `render.yaml`) |
| App crashes: `JWT_SECRET must be set in production` | Add the `JWT_SECRET` environment variable |
| Accounts disappear after a deploy | Expected on a temporary disk; use a volume or Postgres |
| A page works from the home screen but 404s on refresh | SPA fallback missing; it's in `server/src/index.js`, so check `client/dist` was built |
| Video won't play | The video host is down or blocks your domain; replace the URLs in `server/src/catalog.js` |

Always read the host's **logs** first; the error is almost always printed there.
