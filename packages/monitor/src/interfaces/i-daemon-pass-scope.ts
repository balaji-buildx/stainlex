import type { IMonitorDaemonRequest } from './i-monitor-daemon-request.js';
import type { IMonitorRunListener } from './i-monitor-run-listener.js';

/**
 * What every pass of `monitor daemon` reads and does not change (F48, design §8.3): the request, the listener and the
 * signal that ends the daemon.
 */
export interface IDaemonPassScope {
  /** The check directory, the state file, the environment and the build source. */
  request: IMonitorDaemonRequest;
  /** Receives each completed run and each failed pass. */
  onRun: IMonitorRunListener;
  /** Ends the daemon (the CLI's first SIGINT or SIGTERM). */
  signal: AbortSignal;
}
