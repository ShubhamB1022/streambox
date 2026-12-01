import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { loadDb, saveDb } from '../db.js';
import { signToken, requireAuth, isAdminEmail } from '../auth.js';

const router = Router();
// Never send passwordHash to the browser. isAdmin only decides whether the UI shows
// the Admin link; the server re-checks it on every admin request.
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, isAdmin: isAdminEmail(u.email) });

// POST /api/auth/signup  { name, email, password }
router.post('/signup', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 6) {
    return res.status(400).json({ error: 'Enter a name, a valid email and a password of at least 6 characters' });
  }
  const db = loadDb();
  if (db.users.some((u) => u.email === email)) {
    return res.status(409).json({ error: 'That email is already registered' });
  }
  // bcrypt hashes the password with a random salt; we store only the hash.
  const user = { id: randomUUID(), name, email, passwordHash: await bcrypt.hash(password, 10) };
  db.users.push(user);
  db.lists[user.id] = [];
  saveDb(db);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/login  { email, password }
router.post('/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const user = loadDb().users.find((u) => u.email === email);
  // Same message for "no such user" and "wrong password" so attackers can't probe emails.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

// GET /api/auth/me  -> who am I? (used when the page reloads)
router.get('/me', requireAuth, (req, res) => {
  const user = loadDb().users.find((u) => u.id === req.userId);
  if (!user) return res.status(401).json({ error: 'Account not found' });
  res.json({ user: publicUser(user) });
});

export default router;
