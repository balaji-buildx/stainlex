/**
 * The daemon's health file, beside the state file (D-9). The image's `HEALTHCHECK` (`docker/monitor/healthcheck.mjs`)
 * reads it by this name and in the shape of `IDaemonHealth`.
 */
export const daemonHealthFileName = 'daemon-health.json';

/** The longest `staleAfter` lies ahead of `writtenAt` outside a run: five minutes (D-9). */
export const daemonHealthCeilingMs = 300_000;
