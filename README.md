# StreamBox: a Netflix-style app, built end to end

A full-stack streaming app you can run, read, change and deploy:

- **Frontend:** React 19 + Vite + React Router, with a custom video player built on `hls.js`
- **Backend:** Node.js + Express 5 REST API
- **Auth:** sign up / sign in with bcrypt-hashed passwords and JWT tokens; admin role from server settings
- **Data:** PostgreSQL in production (data survives deploys), or a zero-setup JSON file for local development; see `docs/POSTGRES.md`
- **Deployment:** one service that serves both API and website, via Render (`render.yaml`) or Docker (`Dockerfile`)

> It's named StreamBox instead of Netflix on purpose: you can put it on your portfolio without using another company's brand.

## Features

| Feature | What it does |
|---|---|
| **Homepage** | Rotating featured banner with Play / More Info; rows for Continue Watching, Recommended For You, a Top 10 with rank numbers (from real plays), Trending Now, Popular, Top Rated, Recently Added and each category; arrow buttons on desktop, swipe on mobile; hover cards; loading skeletons; navbar that turns solid on scroll and a hamburger menu on phones |
| **Video player** | Play/pause, ±10 s, volume/mute, timeline with buffered bar, speed 0.5×–2×, full screen, buffering spinner, error screen with Retry. Quality, subtitle and audio-track menus appear when the stream offers them (HLS). Keyboard shortcuts below |
| **Continue Watching** | Position saved every 10 s, on pause and on leaving; resumes where you left off; red progress bar on cards; ✕ removes a title; finished titles (95%+) drop off automatically |
| **Details page** | Backdrop, poster, description, year, duration, genres, language, rating, director and cast (only where verified); Play/Resume, Trailer (pop-up player), + My List; "More Like This" |
| **Search & discovery** | Search by title, genre, director or actor with as-you-type suggestions (keyboard friendly); filter by genre, language and decade; sort by best match, rating, newest or A–Z; "Show more" pagination; all choices kept in the URL |
| **Account** | Profile page: display name, avatar colour, change password (signs out other devices), "sign out of all devices", viewing activity |
| **Recommendations** | "Recommended For You" from your own watch history and My List: genres you watch get weight, unwatched titles are scored against them, rating breaks ties |
| **Admin dashboard** | `/admin` for accounts in `ADMIN_EMAILS`: totals, weekly plays, completion rate, most watched titles and genres, recent activity; user management (sign out a user everywhere, delete non-admin accounts); add / edit / delete movies; poster and backdrop upload; video and trailer URLs; feature on homepage; add / rename / delete categories (homepage rows); uploads checked by file signature and dimensions, unused uploads cleaned up. Every admin request is checked on the server |
| **Security** | bcrypt passwords (8+ characters), JWTs that can be revoked (password change, sign out everywhere), rate-limited sign-in/sign-up, server-side validation, security headers, long-term caching for built files |

**Player shortcuts:** Space or K play/pause · ← / → (or J / L) seek 10 s · ↑ / ↓ volume · M mute · F full screen · Esc close menu.

## How it fits together

```
 Browser (React app)                          Express server (Node.js)
 ┌───────────────────────┐   fetch /api/...   ┌───────────────────────────────────┐
 │ pages: Browse, Title, │ ─────────────────▶ │ /api/auth      signup/login/me    │
 │ Watch, Search, MyList,│   + JWT header     │ /api/titles    home rows, details │
 │ Admin                 │ ◀───────────────── │ /api/progress  Continue Watching  │──▶ data/db.json
 │ VideoPlayer (hls.js)  │      JSON          │ /api/my-list   saved titles       │    (users, lists, titles,
 └───────────────────────┘                    │ /api/admin     admin only         │     categories, progress)
          ▲                                   └───────────────────────────────────┘
          │  in production Express also serves the built React files (client/dist),
          │  /images (artwork in the repo) and /uploads (admin uploads)
 <video> streams straight from the video host (CDN), not through our server
```

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
cd streambox
npm run setup      # installs root, server and client dependencies
npm run dev        # starts API on :4000 and website on :5173
```

Open http://localhost:5173, click **Sign up now**, create an account, and browse.

**To become an admin locally:** copy `server/.env.example` to `server/.env`, set `ADMIN_EMAILS` to the email you signed up with, and restart `npm run dev`. An **Admin** link then appears in the navbar.

To run it the way it runs in production (one server, built frontend):

```bash
npm run build      # React -> client/dist
npm start          # Express serves API + website on http://localhost:4000
```

## Project structure

```
streambox/
├── package.json          root scripts (setup, dev, build, start)
├── Dockerfile            container image for any host
├── render.yaml           one-file deployment to Render
├── server/               ── BACKEND ──
│   ├── .env.example      settings template (copy to .env)
│   ├── public/images/    CC-licensed posters and backdrops (see docs/CREDITS.md)
│   ├── scripts/          import-json.js: copy a JSON database into PostgreSQL safely
│   └── src/
│       ├── index.js      creates the Express app, mounts routes, serves images + React build
│       ├── auth.js       JWT (with revocable token versions), requireAuth / optionalAuth / requireAdmin
│       ├── rateLimit.js  small in-memory rate limiter for sign-in, sign-up, password changes
│       ├── avatars.js    the allowed avatar ids
│       ├── store/        storage backends with one shared interface: postgres.js (when DATABASE_URL is set), json.js
│       ├── db.js         the JSON file itself; adds new sections to older files automatically
│       ├── catalog.js    seed data copied into the database on first start
│       ├── content.js    shared helpers: similar titles, view counts, Continue Watching, recommendations, search
│       └── routes/       auth, titles, progress, list, admin: one file per resource
├── client/               ── FRONTEND ──
│   ├── vite.config.js    dev server + proxy of /api, /images, /uploads to :4000
│   └── src/
│       ├── App.jsx       routes + login and admin guards
│       ├── api.js        fetch wrapper: token, errors, uploads, session expiry
│       ├── AuthContext.jsx  global logged-in user state
│       ├── components/   Navbar, Hero, Row, TitleCard, Avatar, VideoPlayer, TrailerModal, Skeleton, Toast, Footer
│       └── pages/        Login, Browse, TitleDetails, Watch, Search, MyList, Account, NotFound, admin/
└── docs/
    ├── LEARNING.md       how every piece works + what to build next
    ├── DEPLOYMENT.md     putting it on the internet, step by step
    └── CREDITS.md        licences for the films, artwork and streams
```

## API reference

"Login" = send the header `Authorization: Bearer <token>`. "Admin" = login + email listed in `ADMIN_EMAILS`.

| Method | Path | Access | What it does |
|---|---|---|---|
| GET | `/api/health` | public | Health check for the hosting platform |
| POST | `/api/auth/signup` | public | `{name,email,password}` → `{token,user}` |
| POST | `/api/auth/login` | public | `{email,password}` → `{token,user}` |
| GET | `/api/auth/me` | login | The current user (includes `isAdmin`, `avatar`, `createdAt`) |
| PATCH | `/api/auth/me` | login | `{name?, avatar?}` → updated user |
| POST | `/api/auth/change-password` | login | `{currentPassword, newPassword}` → `{token,user}`; other devices are signed out |
| POST | `/api/auth/logout-all` | login | Every existing session stops working |
| GET | `/api/titles?q=` | public | All titles, or search by title, genre or language (kept for compatibility) |
| GET | `/api/titles/search` | public | `q, genre, language, decade, sort (relevance\|rating\|newest\|title), page, limit` → `{items,total,page,pages,facets}` |
| GET | `/api/titles/home` | public (+login) | Featured titles and homepage rows; with login also `continueWatching` |
| GET | `/api/titles/:id` | public (+login) | Details + `similar`; with login also `inMyList` and `progress` |
| GET | `/api/titles/:id/play` | login | `{videoUrl, startAt}` (startAt = where to resume) |
| GET | `/api/progress` | login | Your Continue Watching list |
| PUT | `/api/progress/:id` | login | `{position, duration}` in seconds → save progress |
| DELETE | `/api/progress/:id` | login | Remove from Continue Watching |
| GET | `/api/progress/history` | login | Everything you've watched, finished or not (read-only) |
| GET | `/api/my-list` | login | Your saved titles |
| POST / DELETE | `/api/my-list/:id` | login | Add to / remove from My List |
| GET | `/api/admin/stats` | admin | Totals + recent activity |
| GET / POST | `/api/admin/titles` | admin | List all (with video URLs) / add a movie |
| GET / PUT / DELETE | `/api/admin/titles/:id` | admin | Read / edit / delete a movie |
| PATCH | `/api/admin/titles/:id/featured` | admin | `{featured: true\|false}` |
| GET / POST | `/api/admin/categories` | admin | List / add a category |
| PUT / DELETE | `/api/admin/categories/:key` | admin | Rename / delete a category |
| GET | `/api/admin/users` | admin | Accounts (never password hashes) with activity counts |
| POST | `/api/admin/users/:id/logout` | admin | Sign a user out of every device |
| DELETE | `/api/admin/users/:id` | admin | Delete a non-admin account and its data |
| POST | `/api/admin/uploads` | admin | Raw JPEG/PNG/WebP body (max 5 MB) → `{url}` |

## Environment variables

Set them in `server/.env` locally (see `server/.env.example`) and in your host's settings in production.

| Name | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | none | PostgreSQL connection string. Set: data is stored in PostgreSQL. Unset: the JSON file is used |
| `ADMIN_EMAILS` | none | Comma-separated emails that get admin rights |
| `JWT_SECRET` | dev value | Secret that signs login tokens. **Required in production.** |
| `DB_PATH` | `server/data/db.json` | Where the JSON database lives; uploads go in an `uploads/` folder next to it |
| `PORT` | `4000` | Port the server listens on (hosts set this for you) |
| `NODE_ENV` | none | Set to `production` when deployed |

Next: read [docs/LEARNING.md](docs/LEARNING.md), then [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
