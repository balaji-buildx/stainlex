import type { JsonValue } from '@stainlex/config';

import type { IScenarioCall } from './i-scenario-call.js';

/**
 * The input file a conformance driver reads: one scenario's client and calls (unconfirmed name).
 *
 * @remarks
 * Written with neutral names (D77): the options and calls are the scenario's own, unmapped, and the
 * driver maps them through its name map. The driver template keeps a mirror of this shape, which its
 * `mirrored-types.spec.ts` checks this one is assignable to.
 */
export interface IDriverInput {
  /** The scripted server's origin, `http://127.0.0.1:<port>`, that fixture hosts are rewritten to. */
  serverOrigin: string;
  /** The host suffix of a fixture origin, `.conformance.invalid` (D70). */
  fixtureHostSuffix: string;
  /** The client's constructor options by neutral name, exactly as the scenario states them. */
  clientOptions: Record<string, JsonValue>;
  /** The calls, run in order, exactly as the scenario states them. */
  calls: IScenarioCall[];
  /** Whether the driver records the client's log lines: the scenario client's `captureLogs`. */
  captureLogs?: true;
}
