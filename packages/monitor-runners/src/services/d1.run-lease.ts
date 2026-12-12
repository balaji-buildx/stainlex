import { d1LeaseDurationMs, d1Statements } from '../constants/d1-statements.constant.js';
import type { ID1Database } from '../interfaces/i-d1-database.js';
import type { IRunLease } from '@stainlex/monitor';

/**
 * The `IRunLease` over a D1 row (F48, M16 appendix §C.2): one guarded `UPDATE` takes it, one frees it.
 *
 * @remarks
 * A lease lasts 15 minutes, so a run that died without giving it back blocks the next one for at most that long.
 */
export class D1RunLease implements IRunLease {
  /** @param database - the Worker's D1 binding. */
  constructor(private readonly database: ID1Database) {}

  /**
   * Takes the lease when nobody holds an unexpired one.
   *
   * @param holder - names this run.
   * @param now - the instant of the attempt, from `IClock`.
   * @returns `true` when the guarded update changed the row, `false` when another run holds the lease.
   */
  async take(holder: string, now: Date): Promise<boolean> {
    const nowMs = now.getTime();
    const result = await this.database
      .prepare(d1Statements.takeLease)
      .bind(holder, nowMs + d1LeaseDurationMs, nowMs)
      .run();
    return result.meta.changes === 1;
  }

  /**
   * Frees the lease; a lease another holder took since is left alone.
   *
   * @param holder - the name given to {@link take}.
   * @returns once the update has run.
   */
  async giveBack(holder: string): Promise<void> {
    await this.database.prepare(d1Statements.giveBackLease).bind(holder).run();
  }
}
