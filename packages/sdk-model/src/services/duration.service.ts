import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { millisecondsPerSecond } from '../constants/retry-defaults.constant.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';

/**
 * The ISO 8601 durations stainlex converts: days, then a time part of hours, minutes and seconds
 * (the seconds may have a fraction). At least one field must be present, and a `T` must have one.
 */
const isoDurationPattern =
  /^P(?!$)(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

/** The milliseconds in one day, hour, minute and second, in the order the pattern captures them. */
const millisecondsPerField: readonly number[] = [
  86_400 * millisecondsPerSecond,
  3600 * millisecondsPerSecond,
  60 * millisecondsPerSecond,
  millisecondsPerSecond,
];

/**
 * Reads the timeouts of `stainless.yml`: `client_settings.default_timeout` and a method's
 * `default_request_options.timeout` (F12, M2a task 28).
 *
 * @remarks
 * A duration is a non-negative integer of milliseconds, or an ISO 8601 duration
 * `P[nD][T[nH][nM][n[.n]S]]`. Years, months and weeks are refused, because their length in
 * milliseconds is not fixed. The config schema checks only that the value is a number or a string,
 * so this is the one place the grammar lives, and a bad value is `Config/InvalidDuration` (Error) at
 * its key, beside every other finding. Which ISO 8601 forms Stainless itself accepts is UNCONFIRMED:
 * the config reference says only "ms or ISO 8601". Two refusals in particular are stainlex's own and
 * UNCONFIRMED: a quoted millisecond value such as `'60000'`, and a lowercase duration such as
 * `pt60s`. If Stainless accepts either, stainlex fails a file Stainless builds.
 *
 * A known limit (M2a task 28 fix round 1): a timeout above 2,147,483,647 ms (2³¹−1, about 24.8 days,
 * for example `P30D`) is accepted, but Node's `setTimeout` clamps it to 1 ms, so every attempt of the
 * generated client times out at once. It is not refused; the controller logs it as a decision.
 */
export class DurationService {
  /**
   * @param keyPathService - locates a refused value's key.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Converts a duration to milliseconds.
   *
   * @param value - milliseconds, or an ISO 8601 duration such as `PT1M30.5S`.
   * @returns the milliseconds, a fractional result rounded to the nearest one, or `null` when the
   *   value is not a duration stainlex converts: a negative or fractional number, a year, month or
   *   week, or any other text.
   */
  parseDurationMs(value: number | string): number | null {
    if (typeof value === 'number') {
      return Number.isInteger(value) && value >= 0 ? value : null;
    }
    const fields = isoDurationPattern.exec(value)?.slice(1);
    if (fields === undefined) {
      return null;
    }
    const milliseconds = fields.reduce(
      (total, field: string | undefined, index) =>
        total + (field === undefined ? 0 : Number(field) * (millisecondsPerField[index] ?? 0)),
      0,
    );
    return Math.round(milliseconds);
  }

  /**
   * Reads one timeout key of the config, reporting a value it cannot use.
   *
   * @param keyTokens - the key's tokens, for the finding's position.
   * @param value - the key's value; `undefined` when the key is not set.
   * @param context - the config positions and the collector.
   * @returns the milliseconds, or `null` when the key is unset or its value is refused:
   *   - `null`, which only a method's `timeout` admits, is `Config/NotYetHonoured` (Error), because
   *     whether it means "no timeout" or "the client's timeout" is UNCONFIRMED (ruling N8);
   *   - a value `parseDurationMs` cannot convert is `Config/InvalidDuration` (Error).
   */
  resolveDurationMs(
    keyTokens: readonly string[],
    value: number | string | null | undefined,
    context: ISdkModelBuildContext,
  ): number | null {
    if (value === undefined) {
      return null;
    }
    const milliseconds = value === null ? null : this.parseDurationMs(value);
    if (milliseconds === null) {
      const location = this.keyPathService.locateConfigKey(context.configDocument, keyTokens);
      const keyPath = location.config?.keyPath ?? keyTokens.join('.');
      context.collector.add(
        value === null
          ? {
              code: 'Config/NotYetHonoured',
              severity: DiagnosticSeverity.error,
              message: `${keyPath} is null, which is not honoured yet: whether it means no timeout or the client's timeout is unconfirmed, so the client's timeout applies.`,
              location,
              target: null,
              fix: 'Remove the timeout, or set it in milliseconds or as an ISO 8601 duration.',
            }
          : {
              code: 'Config/InvalidDuration',
              severity: DiagnosticSeverity.error,
              message: `${keyPath} is ${JSON.stringify(value)}, which is neither a whole number of milliseconds nor an ISO 8601 duration of days, hours, minutes and seconds, so it is ignored and the timeout it would override applies.`,
              location,
              target: null,
              fix: 'Write milliseconds, such as 60000, or an ISO 8601 duration, such as PT60S.',
            },
      );
    }
    return milliseconds;
  }
}
