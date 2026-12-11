/**
 * One schedule of a coverage fixture. The schedule export shape is UNCONFIRMED (raw 10 section 1.2).
 */
export interface IRunscopeFixtureSchedule {
  /** A preset interval such as `30s`; absent on a cron schedule. */
  interval?: string;
  /** A cron expression (UTC); absent on an interval schedule. */
  cron?: string;
}
