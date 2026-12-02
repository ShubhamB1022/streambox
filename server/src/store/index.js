// Picks the storage backend once, at start-up:
//   DATABASE_URL set   -> PostgreSQL (production: data survives deploys and restarts)
//   DATABASE_URL unset -> the JSON file (local development, zero setup)
// Both export the same functions, so the rest of the server just uses `store.*`.
const store = process.env.DATABASE_URL
  ? await import('./postgres.js')
  : await import('./json.js');

export default store;
