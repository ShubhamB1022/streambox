# StreamBox: a Netflix-style app, built end to end

A full-stack streaming app you can run, read, change and deploy:

- **Frontend:** React 19 + Vite + React Router (browse rows, hero banner, search, video player, My List)
- **Backend:** Node.js + Express 5 REST API
- **Auth:** sign up / sign in with bcrypt-hashed passwords and JWT tokens
- **Data:** a JSON-file database (easy to swap for PostgreSQL later; see `docs/LEARNING.md`)
- **Deployment:** one service that serves both API and website, via Render (`render.yaml`) or Docker (`Dockerfile`)

> It's named StreamBox instead of Netflix on purpose: you can put it on your portfolio without using another company's brand.

## How it fits together

```
 Browser (React app)                          Express server (Node.js)
 ┌───────────────────────┐   fetch /api/...   ┌──────────────────────────────┐
 │ pages: Login, Browse, │ ─────────────────▶ │ /api/auth    signup/login/me │
 │ Search, MyList, Watch │   + JWT header     │ /api/titles  catalog, search │──▶ catalog.js (movies)
 │ AuthContext (user)    │ ◀───────────────── │ /api/my-list saved titles    │──▶ data/db.json (users, lists)
 └───────────────────────┘      JSON          └──────────────────────────────┘
          ▲                                                 │
          └────── in production Express also serves the built React files (client/dist)
 <video> tag streams the MP4 straight from the video host (CDN), not through our server
```

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
cd streambox
npm run setup      # installs root, server and client dependencies
npm run dev        # starts API on :4000 and website on :5173
```

Open http://localhost:5173, click **Sign up now**, create an account, and browse.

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
│   └── src/
│       ├── index.js      creates the Express app, mounts routes, serves React build
│       ├── auth.js       JWT sign/verify + requireAuth middleware
│       ├── db.js         JSON-file database helpers
│       ├── catalog.js    the movies and home-page rows
│       └── routes/       auth.js, titles.js, list.js: one file per resource
├── client/               ── FRONTEND ──
│   ├── vite.config.js    dev server + proxy of /api to :4000
│   └── src/
│       ├── main.jsx      mounts React, router, auth provider
│       ├── App.jsx       routes + "must be logged in" guard
│       ├── api.js        fetch wrapper that attaches the token
│       ├── AuthContext.jsx  global logged-in user state
│       ├── components/   Navbar, Hero, Row, TitleCard
│       └── pages/        Login, Browse, Search, MyList, Watch
└── docs/
    ├── LEARNING.md       how every piece works + what to build next
    └── DEPLOYMENT.md     putting it on the internet, step by step
```

## API reference

| Method | Path | Login? | What it does |
|---|---|---|---|
| GET | `/api/health` | no | Health check for the hosting platform |
| POST | `/api/auth/signup` | no | `{name,email,password}` → `{token,user}` |
| POST | `/api/auth/login` | no | `{email,password}` → `{token,user}` |
| GET | `/api/auth/me` | yes | The current user |
| GET | `/api/titles?q=` | no | All titles, or search by title/genre |
| GET | `/api/titles/home` | no | Featured title + rows for the home page |
| GET | `/api/titles/:id` | no | One title's details |
| GET | `/api/titles/:id/play` | yes | The video URL |
| GET | `/api/my-list` | yes | Your saved titles |
| POST | `/api/my-list/:id` | yes | Add to My List |
| DELETE | `/api/my-list/:id` | yes | Remove from My List |

"Login? yes" means send the header `Authorization: Bearer <token>`.

## Environment variables

| Name | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | Port the server listens on (hosts set this for you) |
| `JWT_SECRET` | dev value | Secret that signs login tokens. **Required in production.** |
| `DB_PATH` | `server/data/db.json` | Where the JSON database file lives |
| `NODE_ENV` | — | Set to `production` when deployed |

Next: read [docs/LEARNING.md](docs/LEARNING.md), then [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
