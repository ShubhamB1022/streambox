// JWT helpers. A JWT is a signed string the server gives the user at login.
// The browser sends it back on every request ("Authorization: Bearer <token>"),
// and the server verifies the signature instead of keeping a session in memory.
import jwt from 'jsonwebtoken';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

export function signToken(user) {
  return jwt.sign({ sub: user.id }, SECRET, { expiresIn: '7d' });
}

// Middleware: put it in front of any route that needs a logged-in user.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in' });
  try {
    req.userId = jwt.verify(token, SECRET).sub;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired, please log in again' });
  }
}
