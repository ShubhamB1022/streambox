// A small in-memory rate limiter (no extra dependency).
// Example: rateLimit({ windowMs: 15 * 60_000, max: 10 }) allows 10 requests per
// 15 minutes per visitor, then answers 429 "Too many attempts".
//
// Limits are kept in this server's memory, so they reset when it restarts and are not
// shared between several servers. That's fine for one Render instance; a bigger
// deployment would keep the counters in Redis.

export function rateLimit({ windowMs, max, key = (req) => req.ip, message = 'Too many attempts. Please wait a few minutes and try again.' }) {
  const hits = new Map(); // key -> { count, resetAt }

  // Forget expired entries now and then so memory doesn't grow forever.
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const k = key(req);
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    next();
  };
}
