/**
 * Keeps two runs of one monitor from running at once (F48, M16 design §10, appendix §A.1).
 *
 * @remarks
 * `NoRunLease` always grants it (the CLI, the daemon and Lambda, whose guards are reserved concurrency and the due
 * selection); the Workers runner binds a D1 lease and the Cloud Run runner a Cloud Storage one.
 */
export interface IRunLease {
  /**
   * Tries to take the lease.
   *
   * @param holder - names this run, so only its holder gives it back.
   * @param now - the instant of the attempt, from `IClock`; an expiring lease compares it with the holder's deadline.
   * @returns `true` when this run now holds the lease, `false` when another run does.
   */
  take(holder: string, now: Date): Promise<boolean>;

  /**
   * Gives the lease back; a lease another holder has since taken is left alone.
   *
   * @param holder - the name given to {@link take}.
   * @returns once the lease is free.
   */
  giveBack(holder: string): Promise<void>;
}
