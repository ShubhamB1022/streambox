# Learning guide: how StreamBox works

Read this with the code open next to it. Each section names the files to look at.

## 1. The big picture: what "full stack" means

A web app has three layers:

1. **Frontend (client):** what runs in the browser. HTML, CSS and JavaScript, here written with React.
2. **Backend (server):** a program on a computer you control. It owns the data, checks who you are, and answers requests. Here: Node.js + Express.
3. **Database:** where data survives restarts. Here: a JSON file. In real products: PostgreSQL, MySQL or MongoDB.

They talk over **HTTP**. The browser sends a request (`GET /api/titles/home`) and the server sends back a response (status code + JSON). This style of API is called **REST**: URLs name *things* (titles, my-list) and HTTP methods name *actions* (GET read, POST create, DELETE remove).

**Exercise:** with `npm run dev` running, open DevTools (F12) → Network tab, then click around the app. Every `/api/...` row is one request/response.

## 2. The backend, step by step (`server/src/`)

### `index.js`: the app
- `express()` creates the server; `app.use(express.json())` turns JSON request bodies into `req.body`.
- `app.use('/api/auth', authRoutes)` mounts a group of routes under a prefix.
- **Middleware** are functions that run in order: `(req, res, next) => ...`. Each one either answers (`res.json(...)`) or calls `next()` to pass the request on. Logging, auth checks and error handling are all middleware.
- At the bottom, if `client/dist` exists, Express serves the built React files, and any unknown page returns `index.html`. This is the **SPA fallback**: React Router decides what `/watch/sintel` shows, so the server only has to hand over the app.

### `routes/auth.js`: sign up and log in
- **Never store passwords.** `bcrypt.hash(password, 10)` produces a one-way hash with a random salt. At login, `bcrypt.compare` checks a typed password against the hash. If the database leaks, the passwords don't.
- **Validate input on the server.** The browser's `required` attributes are a convenience; anyone can call the API with `curl` and skip them.
- The login error is the same for "no such email" and "wrong password", so an attacker can't use it to discover which emails have accounts.
- HTTP status codes carry meaning: `201` created, `400` bad input, `401` not logged in, `404` not found, `409` conflict (email taken).

### `auth.js`: JWT (JSON Web Tokens)
- After login the server signs a token `{ sub: userId, exp: ... }` with `JWT_SECRET`.
- The browser keeps it and sends `Authorization: Bearer <token>` with each request.
- `requireAuth` verifies the signature. If valid, it trusts the user id inside and sets `req.userId`. Nobody can forge a token without the secret, which is why the secret must be long, random and private.
- Trade-off to know for interviews: tokens in `localStorage` are simple but readable by any script on the page (XSS risk). The alternative is an `httpOnly` cookie, which scripts can't read but which needs CSRF protection.

### `db.js`: the database
Each request loads the whole JSON file, changes it, and writes it back. Fine for learning; breaks down with many users or more than one server (two requests at once can overwrite each other). Section 7 shows how the PostgreSQL version fixes this.

### `routes/titles.js` and `routes/list.js`
- `/titles/home` returns everything the home page needs in **one** request instead of one per row.
- `/titles/:id/play` is the only place the video URL is sent, and it requires login. Real services go further and return **signed URLs** that expire after a few minutes.
- `router.use(requireAuth)` in `list.js` protects every My List route at once.

## 3. The frontend, step by step (`client/src/`)

### React in one paragraph
A **component** is a function that returns JSX (HTML-like syntax). **Props** are its inputs (`<Row title="..." items={...} />`). **State** (`useState`) is data that, when changed, makes React re-render the component. **Effects** (`useEffect`) run code after render, such as fetching data. That's 90% of React.

### Files
- `main.jsx`: mounts the app inside `<BrowserRouter>` (URL routing) and `<AuthProvider>` (login state).
- `App.jsx`: maps URLs to pages. `Protected` redirects to `/login` if nobody is logged in.
- `AuthContext.jsx`: **Context** shares one value (the user) with every component without passing props down manually. On page load it calls `/auth/me` to restore the session from the saved token.
- `api.js`: every request goes through one function, so the token header and error handling live in a single place.
- `pages/Browse.jsx`: the fetch → loading → data pattern you'll write over and over:
  ```js
  const [data, setData] = useState(null);
  useEffect(() => { api('/titles/home').then(setData) }, []);  // [] = run once
  if (!data) return <p>Loading…</p>;
  ```
- `pages/Search.jsx`: keeps the query in the URL (`?q=`) and **debounces** with `setTimeout`, so typing "comedy" makes one request instead of six.
- `pages/Watch.jsx`: loads the title and its video URL together with `Promise.all`, then hands them to the player and saves progress. The video streams directly from the video host, so our server never carries video traffic.

### `vite.config.js`: the dev proxy
In development the site runs on `:5173` and the API on `:4000`. The proxy forwards `/api`, `/images` and `/uploads` so the browser sees one origin and you don't need CORS. In production Express serves both, so the same relative URLs keep working. That's why `api.js` never hard-codes a host.

## 4. How the bigger features work

### The video player (`components/VideoPlayer.jsx`)
- **HLS** splits a video into small chunks at several qualities, listed in a `.m3u8` playlist. Browsers can't read these on their own, so `hls.js` downloads the chunks and feeds them to the `<video>` element. It also tells us the available qualities, subtitle tracks and audio tracks, which become the settings menu.
- `import('hls.js')` is a **dynamic import**: the 600 kB library is only downloaded when an HLS video plays. Open DevTools → Network and watch it appear only on the Watch page.
- The custom controls just call the video element's own API: `video.play()`, `video.currentTime = 30`, `video.playbackRate = 1.5`, `element.requestFullscreen()`. React state mirrors the video's events (`timeupdate`, `waiting`, `ended`…) so the UI stays in sync.
- Keyboard shortcuts are one `keydown` listener on `window`, removed again when the player unmounts (the function returned from `useEffect`).

### Continue Watching (`routes/progress.js`, `pages/Watch.jsx`)
- The browser reports the position (`PUT /api/progress/:id`) every 10 s of playback, on pause, and when you leave. Leaving uses `fetch(..., { keepalive: true })`, which lets the request finish even while the page closes.
- A subtle bug this avoids: when a video starts, the first position report can be 0:00, *before* the player has jumped to your saved spot. Saving that would erase your progress, so `Watch.jsx` ignores reports until playback reaches the resume point.
- The user id always comes from the verified token (`req.userId`), never from the request body, so nobody can read or change someone else's progress.
- "Trending" and "Popular" are calculated from these same progress records (`content.js` → `viewCounts`), so they need no extra storage.

### Admin (`routes/admin.js`, `pages/admin/`)
- **Authentication** asks who you are (the token). **Authorization** asks what you may do (admin or not). `requireAdmin` does both on the server for every admin route. The React `AdminOnly` guard only hides pages, because anyone can call the API directly with `curl`.
- **Validate on the server.** `validateTitle` checks every field and returns per-field messages, which the form shows next to each input. It also rejects `javascript:` links, which would otherwise run code in visitors' browsers.
- **Uploads** are checked by their first bytes ("magic numbers"), not only by the name or type the browser claims, and get a random file name so they can't overwrite each other.

### Recommendations (`content.js` → `recommendations`)
A **content-based** recommender in about 30 lines: every title you watched adds weight to its genres (more if you finished it), every unwatched title gets a score for how well its genres match, and the rating breaks ties. Interview tip: the other big family is **collaborative filtering** ("people who watched X also watched Y"), which needs many users' data, so it suits a later stage.

### Search (`content.js` → `searchTitles`)
Filters narrow the list, a sort function orders it, and `slice()` cuts out one page. The response also carries **facets** (every genre, language and decade that exists), so the filter menus are built from real data and can never offer an option with zero results across the whole catalog. All choices live in the URL (`useSearchParams`), which makes searches shareable and keeps the Back button working.

### Sessions you can revoke (`auth.js`)
A JWT is valid until it expires, even if the password changes. To fix that, each user has a `tokenVersion` and every token carries the version it was issued with. Changing the password or pressing "Sign out of all devices" increases the version, so every older token is rejected at once. That's the same idea as "log out everywhere" on Google or Netflix.

### Rate limiting (`rateLimit.js`)
Counts requests per visitor (and per account for sign-in) in a time window and answers **429 Too Many Requests** past the limit. That makes guessing passwords impractically slow. `app.set('trust proxy', 1)` matters: behind Render's proxy, every request would otherwise appear to come from the proxy's address.

### A race condition we fixed
Sign-up used to load the database, wait for password hashing, then save. Two sign-ups at the same moment could each save their own copy, and the second save erased the first new user. The fix is to do the slow work (hashing) first, then load, check and save with no waiting in between. Look for this pattern whenever code reads, then `await`s, then writes.

### Upgrading an existing database (`db.js` → `upgrade`)
New sections (`titles`, `categories`, `progress`) are added to an older `db.json` the first time the new code reads it, without touching existing users or lists. This is a tiny version of what database **migrations** do.

## 5. How real Netflix differs (good interview material)

| Concern | StreamBox | Netflix-scale |
|---|---|---|
| Video delivery | HLS test streams and MP4 files from public hosts; quality chosen by `hls.js` | Every title **transcoded** in-house into many bitrates and codecs, served from Netflix's own **CDN** (Open Connect) inside internet providers' networks |
| Content protection | Login check before giving the URL | Signed expiring URLs + **DRM** (Widevine/FairPlay) |
| Data | One PostgreSQL database (JSON file for local development) | Many databases (Cassandra, MySQL), caches (EVCache/Redis) |
| Architecture | One server | Hundreds of **microservices** behind an API gateway |
| Recommendations | Hand-made rows | Machine-learning ranking per user |
| Reliability | One instance | Many regions, autoscaling, chaos testing |

## 6. Exercises: build these yourself, in this order

Each one teaches a new skill. Try first, then compare with how others do it. (The details page, Continue Watching, the HLS player and the admin dashboard started life on this list; read their code in section 4 once you've tried a version yourself.)

1. **Skip Intro button:** add an optional `introEnd` (seconds) to titles and the admin form; show "Skip Intro" while `currentTime < introEnd`. *(extending a data model end to end)*
2. **Profiles:** several profiles per account ("Kids", "Mum"), each with its own list and progress. *(data modelling)*
3. **Add a migration:** a `ratings` table so viewers can rate titles (thumbs up/down), plus migration 2 in `store/postgres.js`. *(SQL, schema changes)*
4. **Tests:** API tests with `vitest` + `supertest`; component tests with React Testing Library. *(testing)*
5. **CI:** a GitHub Actions workflow that runs the tests on every push. *(automation)*
6. **Cloud uploads:** send admin uploads to Cloudinary or S3 instead of the server's disk, so they survive redeploys. *(cloud storage)*
7. **Your own HLS:** convert an MP4 to HLS at three qualities with `ffmpeg`, host it, and add it in the admin dashboard. *(how video streaming really works)*
8. **Security hardening:** add `helmet`, rate-limit `/api/auth` with `express-rate-limit`, and move the token to an `httpOnly` cookie. *(security)*

## 7. How StreamBox uses PostgreSQL

StreamBox started on a JSON file and now also runs on PostgreSQL; `docs/POSTGRES.md` has the full schema. The ideas worth learning from the switch:

1. **Repository pattern** (`server/src/store/`): the routes call functions like `store.saveProgress(...)` instead of touching storage directly. Two implementations (JSON and PostgreSQL) share one interface, chosen by `DATABASE_URL`. Swapping the database didn't change a single API response.
2. **Migrations:** schema changes are numbered SQL steps that run once, in order, inside a transaction. You never edit an old migration; you add a new one.
3. **Constraints do the hard work:** `UNIQUE (email)` makes duplicate sign-ups impossible even at the same instant; `ON DELETE CASCADE` removes a deleted user's list and progress automatically; `CHECK` rejects a rating of 11.
4. **Upsert:** `INSERT … ON CONFLICT (user_id, title_id) DO UPDATE` saves progress whether or not a row exists yet, in one atomic statement.
5. **Placeholders, never string building:** `pool.query('SELECT * FROM users WHERE email = $1', [email])`. That's how SQL injection is prevented.
6. **Transactions:** `BEGIN … COMMIT`, or `ROLLBACK` on error, so the import script copies everything or nothing.

Notice that the frontend didn't change at all. It only sees the API, not the database. That separation is the point of having an API.

## 8. A roadmap to "full-stack developer"

1. **Foundations:** HTML, CSS (flexbox, grid), JavaScript (async/await, array methods), Git and GitHub.
2. **Frontend:** React (this project), then TypeScript, then a framework like Next.js.
3. **Backend:** Express (this project), REST design, auth, validation (`zod`).
4. **Databases:** SQL first (PostgreSQL), then an ORM (Prisma or Drizzle).
5. **DevOps:** Docker, CI/CD (GitHub Actions), one cloud (Render or Railway first, then AWS basics: S3, EC2, CloudFront).
6. **Quality:** testing, logging, error tracking, performance.
7. **Build 3 to 4 projects** that each add one new thing, and deploy all of them. Deployed projects with clean READMEs are your portfolio.
