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
Each request loads the whole JSON file, changes it, and writes it back. Fine for learning; breaks down with many users or more than one server (two requests at once can overwrite each other). See section 6 for moving to PostgreSQL.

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
- `pages/Watch.jsx`: `Promise.all` runs three requests in parallel. The `<video>` element streams the file directly from the video host using HTTP range requests, so our server never carries video traffic.

### `vite.config.js`: the dev proxy
In development the site runs on `:5173` and the API on `:4000`. The proxy forwards `/api` calls so the browser sees one origin and you don't need CORS. In production Express serves both, so the same relative URLs keep working. That's why `api.js` never hard-codes a host.

## 4. How real Netflix differs (good interview material)

| Concern | StreamBox | Netflix-scale |
|---|---|---|
| Video delivery | One MP4 file from a public host | Video **transcoded** into many bitrates, split into chunks (**HLS/DASH**), served from a **CDN**. The player switches quality as bandwidth changes (adaptive bitrate). |
| Content protection | Login check before giving the URL | Signed expiring URLs + **DRM** (Widevine/FairPlay) |
| Data | JSON file | Many databases (Cassandra, MySQL), caches (EVCache/Redis) |
| Architecture | One server | Hundreds of **microservices** behind an API gateway |
| Recommendations | Hand-made rows | Machine-learning ranking per user |
| Reliability | One instance | Many regions, autoscaling, chaos testing |

## 5. Exercises: build these yourself, in this order

Each one teaches a new skill. Try first, then compare with how others do it.

1. **Title details modal:** clicking a card opens a popup with the synopsis and Play/My List buttons. *(React state, conditional rendering)*
2. **Continue Watching:** save the video's `currentTime` every few seconds (`onTimeUpdate`) to a new `POST /api/progress/:id` and show a "Continue Watching" row. *(new API route, new data shape)*
3. **Profiles:** several profiles per account ("Kids", "Mum"), each with its own list. *(data modelling)*
4. **Move to PostgreSQL** (next section). *(SQL, real databases)*
5. **Tests:** API tests with `vitest` + `supertest`; component tests with React Testing Library. *(testing)*
6. **CI:** a GitHub Actions workflow that runs the tests on every push. *(automation)*
7. **Admin page:** an `isAdmin` flag and a form to add titles and upload videos to S3 or Cloudinary. *(roles, file uploads, cloud storage)*
8. **Real streaming:** convert an MP4 to HLS with `ffmpeg` and play it with `hls.js`. *(how video streaming really works)*
9. **Security hardening:** add `helmet`, rate-limit `/api/auth` with `express-rate-limit`, and move the token to an `httpOnly` cookie. *(security)*

## 6. Upgrading the database to PostgreSQL

1. Create a free Postgres database (Render, Neon or Supabase all have free tiers) and copy its connection URL.
2. `npm install pg --prefix server`, add `DATABASE_URL` as an environment variable.
3. Create tables:
   ```sql
   CREATE TABLE users (
     id UUID PRIMARY KEY, name TEXT NOT NULL,
     email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL
   );
   CREATE TABLE my_list (
     user_id UUID REFERENCES users(id) ON DELETE CASCADE,
     title_id TEXT NOT NULL, added_at TIMESTAMPTZ DEFAULT now(),
     PRIMARY KEY (user_id, title_id)
   );
   ```
4. Replace `loadDb()/saveDb()` calls in the routes with queries, e.g.
   `await pool.query('SELECT * FROM users WHERE email = $1', [email])`.
   Always use `$1` placeholders, never string concatenation: that's how you prevent **SQL injection**.

Notice that only the route files change. The frontend doesn't know or care what database you use, because it only sees the API. That separation is the point of having an API.

## 7. A roadmap to "full-stack developer"

1. **Foundations:** HTML, CSS (flexbox, grid), JavaScript (async/await, array methods), Git and GitHub.
2. **Frontend:** React (this project), then TypeScript, then a framework like Next.js.
3. **Backend:** Express (this project), REST design, auth, validation (`zod`).
4. **Databases:** SQL first (PostgreSQL), then an ORM (Prisma or Drizzle).
5. **DevOps:** Docker, CI/CD (GitHub Actions), one cloud (Render or Railway first, then AWS basics: S3, EC2, CloudFront).
6. **Quality:** testing, logging, error tracking, performance.
7. **Build 3 to 4 projects** that each add one new thing, and deploy all of them. Deployed projects with clean READMEs are your portfolio.
