/**
 * The SQL the D1 state store and lease run (F48, M16 appendix §C.1 and §C.2): the one copy the schema file
 * `monitor-d1-schema.sql` (task 1032) is checked against.
 *
 * @remarks
 * Each run writes 3 rows whatever the check count: the lease taken, the state replaced, the lease given back. The
 * free tier allows 100,000 rows written a day. The upsert in `writeState` is UNCONFIRMED for D1 (facts G8).
 */
export const d1Statements = {
  /** Reads the state document. */
  readState: "SELECT document FROM _stainlex_monitor_state WHERE id = 'state'",
  /** Replaces the state document: `?1` the document, `?2` the epoch milliseconds. */
  writeState:
    "INSERT INTO _stainlex_monitor_state (id, document, updatedAt) VALUES ('state', ?1, ?2) ON CONFLICT(id) DO UPDATE SET document = excluded.document, updatedAt = excluded.updatedAt",
  /** Takes the lease when it has expired: `?1` the holder, `?2` its deadline, `?3` now. */
  takeLease:
    "UPDATE _stainlex_monitor_lease SET holder = ?1, expiresAt = ?2 WHERE id = 'run' AND expiresAt <= ?3",
  /** Frees the lease when the holder still holds it: `?1` the holder. */
  giveBackLease:
    "UPDATE _stainlex_monitor_lease SET expiresAt = 0 WHERE id = 'run' AND holder = ?1",
} as const;

/** How long a taken lease lasts: 15 minutes, the Worker's wall limit (appendix §C.2). */
export const d1LeaseDurationMs = 900_000;
