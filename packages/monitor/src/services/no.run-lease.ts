import type { IRunLease } from '../ports/run-lease.port.js';

/**
 * The `IRunLease` adapter that never refuses (F48, M16 design §10): for a runtime whose runs cannot overlap, or whose
 * guard lies outside the monitor.
 *
 * @remarks
 * The CLI and the daemon run one at a time by construction, and Lambda is bounded by reserved concurrency and the due
 * selection; only Workers and Cloud Run bind a real lease.
 */
export class NoRunLease implements IRunLease {
  /**
   * Grants the lease to any holder.
   *
   * @returns `true`: the lease is always granted.
   */
  take(): Promise<boolean> {
    return Promise.resolve(true);
  }

  /**
   * Gives nothing back, as nothing was held.
   *
   * @returns once done; there is nothing to give back.
   */
  giveBack(): Promise<void> {
    return Promise.resolve();
  }
}
