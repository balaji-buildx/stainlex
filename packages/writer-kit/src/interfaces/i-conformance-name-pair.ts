/**
 * One option name in a conformance name map: the neutral spelling a scenario uses and the member name
 * the target's SDK uses for it.
 *
 * @remarks
 * Scenarios are written in neutral config and wire names (D77), so one scenario runs against every
 * target; the target's driver maps each name through these pairs.
 */
export interface IConformanceNamePair {
  /** The neutral name, as `stainless.yml` spells it, for example `max_retries`. */
  neutral: string;
  /** The target SDK's member name, for example `maxRetries`. */
  target: string;
}
