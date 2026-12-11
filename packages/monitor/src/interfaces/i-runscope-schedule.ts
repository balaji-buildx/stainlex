/**
 * A Runscope schedule (raw 10 section 1.2: schedules are an API resource; each needs an environment), keys as the
 * fixtures write them.
 *
 * @remarks
 * Every key is UNCONFIRMED: raw 10 does not show a schedule's export shape (`fixture-assumptions.json`,
 * `shape:schedules`, `shape:schedule.interval`). Exactly one of `interval` and `cron` is expected.
 */
export interface IRunscopeSchedule {
  /** The schedule's id; not kept (mapping page section 8). UNCONFIRMED. */
  schedule_uuid?: string;
  /** The id of the environment the schedule runs in. UNCONFIRMED. */
  environment_id?: string;
  /** A free-text note. UNCONFIRMED. */
  note?: string;
  /** A preset interval such as `30s`, `1h` or `1w`; the preset list is UNCONFIRMED. */
  interval?: string;
  /** A five-field cron expression, read in UTC. UNCONFIRMED. */
  cron?: string;
}
