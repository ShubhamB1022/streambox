import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { loadDb, saveDb } from '../db.js';
import { signToken, requireAuth, isAdminEmail } from '../auth.js';
import { rateLimit } from '../rateLimit.js';
import { AVATAR_IDS, DEFAULT_AVATAR } from '../avatars.js';

const router = Router();

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72; // bcrypt only uses the first 72 bytes, so longer adds nothing
const MAX_NAME = 40;

// Never send passwordHash to the browser. isAdmin only decides whether the UI shows
// the Admin link; the server re-checks it on every admin request.
export const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  avatar: u.avatar ?? DEFAULT_AVATAR,
  createdAt: u.createdAt ?? null, // accounts made before this field existed have none
  isAdmin: isAdminEmail(u.email),
});

const passwordProblem = (p) =>
  p.length < MIN_PASSWORD ? `Password must be at least ${MIN_PASSWORD} characters`
  : Buffer.byteLength(p) > MAX_PASSWORD ? `Password must be at most ${MAX_PASSWORD} characters`
  : null;

// Brute-force protection: per visitor IP, and per email for login so one account
// can't be hammered from many IPs.
// 50 per IP is generous for shared networks (college/office Wi-Fi share one IP);
// the per-account limit below is what really stops password guessing.
const authLimit = rateLimit({ windowMs: 15 * 60_000, max: 50 });
const loginPerEmail = rateLimit({
  windowMs: 15 * 60_000,
  max: 10,
  key: (req) => 'email:' + String(req.body?.email ?? '').trim().toLowerCase(),
  message: 'Too many sign-in attempts for this account. Please wait 15 minutes.',
});

// POST /api/auth/signup  { name, email, password }
router.post('/signup', authLimit, async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!name || name.length > MAX_NAME) return res.status(400).json({ error: `Enter a name (up to ${MAX_NAME} characters)` });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address' });
  const problem = passwordProblem(password);
  if (problem) return res.status(400).json({ error: problem });

  // Hash BEFORE loading the database: load → check → save then runs without any
  // waiting in between, so two signups at the same moment can't overwrite each other.
  const passwordHash = await bcrypt.hash(password, 10);
  const db = loadDb();
  if (db.users.some((u) => u.email === email)) {
    return res.status(409).json({ error: 'That email is already registered' });
  }
  const user = { id: randomUUID(), name, email, passwordHash, avatar: DEFAULT_AVATAR, tokenVersion: 0, createdAt: new Date().toISOString() };
  db.users.push(user);
  db.lists[user.id] = [];
  saveDb(db);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/login  { email, password }
router.post('/login', authLimit, loginPerEmail, async (req, res) => {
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
  res.json({ user: publicUser(req.user) });
});

// PATCH /api/auth/me  { name?, avatar? }  -> update profile information
router.patch('/me', requireAuth, (req, res) => {
  const updates = {};
  if (req.body?.name !== undefined) {
    const name = String(req.body.name).trim();
    if (!name || name.length > MAX_NAME) return res.status(400).json({ error: `Name must be 1 to ${MAX_NAME} characters`, fields: { name: 'Required' } });
    updates.name = name;
  }
  if (req.body?.avatar !== undefined) {
    if (!AVATAR_IDS.includes(req.body.avatar)) return res.status(400).json({ error: 'Choose one of the listed avatars' });
    updates.avatar = req.body.avatar;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.userId);
  Object.assign(user, updates);
  saveDb(db);
  res.json({ user: publicUser(user) });
});

// POST /api/auth/change-password  { currentPassword, newPassword }
// Signs out every other device and returns a fresh token for this one.
router.post('/change-password', authLimit, requireAuth, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');
  if (!(await bcrypt.compare(currentPassword, req.user.passwordHash))) {
    return res.status(400).json({ error: 'Your current password is incorrect', fields: { currentPassword: 'Incorrect' } });
  }
  const problem = passwordProblem(newPassword);
  if (problem) return res.status(400).json({ error: problem, fields: { newPassword: problem } });
  if (currentPassword === newPassword) return res.status(400).json({ error: 'Choose a password different from the current one', fields: { newPassword: 'Same as current' } });

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const db = loadDb(); // loaded after the awaits, so nothing is lost meanwhile
  const user = db.users.find((u) => u.id === req.userId);
  user.passwordHash = passwordHash;
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  saveDb(db);
  res.json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/logout-all  -> every token issued so far stops working (all devices)
router.post('/logout-all', requireAuth, (req, res) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.userId);
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  saveDb(db);
  res.status(204).end();
});

export default router;
