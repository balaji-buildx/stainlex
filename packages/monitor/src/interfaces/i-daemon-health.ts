/**
 * What `monitor daemon` writes to `<state dir>/daemon-health.json` so a container `HEALTHCHECK` can tell a live daemon
 * from a hung one (D-9). The daemon never reads it back.
 */
export interface IDaemonHealth {
  /** When the daemon wrote the file, from `IClock`, as an ISO 8601 UTC string. */
  writtenAt: string;
  /** The time after which the daemon counts as hung unless it has written again, as an ISO 8601 UTC string. */
  staleAfter: string;
}
