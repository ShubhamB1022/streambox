// JWT helpers. A JWT is a signed string the server gives the user at login.
// The browser sends it back on every request ("Authorization: Bearer <token>"),
// and the server verifies the signature instead of keeping a session in memory.
//
// Revoking sessions: each user has a tokenVersion (0 if never set). Every token carries
// the version it was issued with. Changing the password or pressing "Sign out
// everywhere" increases the version, so all older tokens stop working at once.
import jwt from 'jsonwebtoken';
import store from './store/index.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

// Admins are the accounts whose email is listed in the ADMIN_EMAILS environment
// variable (comma-separated). It lives in server settings, so nobody can make
// themselves an admin through the app.
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const isAdminEmail = (email) => ADMIN_EMAILS.includes(String(email).toLowerCase());

export function signToken(user) {
  return jwt.sign({ sub: user.id, ver: user.tokenVersion ?? 0 }, SECRET, { expiresIn: '7d' });
}

// Returns { user } for a valid, unrevoked token, or { error }.
async function userFromHeader(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return { error: 'Please log in' };
  let payload;
  try {
    payload = jwt.verify(token, SECRET);
  } catch {
    return { error: 'Session expired, please log in again' };
  }
  const user = await store.findUserById(payload.sub);
  // Tokens issued before versions existed have no "ver"; they count as version 0.
  if (!user || (payload.ver ?? 0) !== (user.tokenVersion ?? 0)) {
    return { error: 'Session expired, please log in again' };
  }
  return { user };
}

// Middleware: put it in front of any route that needs a logged-in user.
export async function requireAuth(req, res, next) {
  const { user, error } = await userFromHeader(req);
  if (error) return res.status(401).json({ error });
  req.userId = user.id;
  req.user = user;
  next();
}

// Middleware for routes that work for everyone but add personal data when logged in
// (e.g. Continue Watching on the home page). An invalid token is simply ignored.
export async function optionalAuth(req, res, next) {
  const { user } = await userFromHeader(req);
  req.userId = user?.id ?? null;
  req.user = user ?? null;
  next();
}

// Middleware: logged in AND an admin. Checked on the server for every admin request,
// so hiding the Admin link in the UI is not the only protection.
export async function requireAdmin(req, res, next) {
  await requireAuth(req, res, () => {
    if (!isAdminEmail(req.user.email)) return res.status(403).json({ error: 'Admins only' });
    next();
  });
}
