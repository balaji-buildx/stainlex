-- The D1 schema of the Cloudflare Workers monitor runner (F48, M16). Written by
-- `stainlex monitor init --target cloudflare-workers` (stainlex __STAINLEX_VERSION__) to `monitor-d1-schema.sql`.
-- Apply it once with `wrangler d1 execute <database> --remote --file monitor-d1-schema.sql`. It is safe to apply
-- again. The tables and columns match the statements the runner runs, so edit it only to add to it.
--
-- _stainlex_monitor_state holds the one state document, so a failure or a recovery is reported once. _stainlex_monitor_lease holds the one
-- run lease, so two overlapping runs never both execute. The row it needs is seeded below, because the runner only
-- updates it. Each run writes 3 rows: the lease taken, the state replaced, the lease given back.
--
-- UNCONFIRMED (raw 12 G8): that D1 accepts the runner's `INSERT ... ON CONFLICT(id) DO UPDATE` upsert on
-- _stainlex_monitor_state. The page says only that D1 is compatible with most of SQLite.

CREATE TABLE IF NOT EXISTS _stainlex_monitor_state (
  id TEXT PRIMARY KEY,
  document TEXT NOT NULL,
  updatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS _stainlex_monitor_lease (
  id TEXT PRIMARY KEY,
  holder TEXT NOT NULL,
  expiresAt INTEGER NOT NULL
);

INSERT OR IGNORE INTO _stainlex_monitor_lease (id, holder, expiresAt) VALUES ('run', '', 0);
