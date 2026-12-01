// JWT helpers. A JWT is a signed string the server gives the user at login.
// The browser sends it back on every request ("Authorization: Bearer <token>"),
// and the server verifies the signature instead of keeping a session in memory.
import jwt from 'jsonwebtoken';
import { loadDb } from './db.js';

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
  return jwt.sign({ sub: user.id }, SECRET, { expiresIn: '7d' });
}

function userIdFromHeader(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return { error: 'Please log in' };
  try {
    return { userId: jwt.verify(token, SECRET).sub };
  } catch {
    return { error: 'Session expired, please log in again' };
  }
}

// Middleware: put it in front of any route that needs a logged-in user.
export function requireAuth(req, res, next) {
  const { userId, error } = userIdFromHeader(req);
  if (error) return res.status(401).json({ error });
  req.userId = userId;
  next();
}

// Middleware for routes that work for everyone but add personal data when logged in
// (e.g. Continue Watching on the home page). An invalid token is simply ignored.
export function optionalAuth(req, res, next) {
  req.userId = userIdFromHeader(req).userId ?? null;
  next();
}

// Middleware: logged in AND an admin. Checked on the server for every admin request,
// so hiding the Admin link in the UI is not the only protection.
export function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    const user = loadDb().users.find((u) => u.id === req.userId);
    if (!user || !isAdminEmail(user.email)) {
      return res.status(403).json({ error: 'Admins only' });
    }
    next();
  });
}
