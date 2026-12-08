import type { IAdoptionReport } from '@stainlex/core';

import type { IAdoptJsonPush } from './i-adopt-json-push.js';
import type { IAdoptJsonRollback } from './i-adopt-json-rollback.js';

/**
 * What `stainlex adopt --format json` prints (F46, F42).
 *
 * @remarks
 * A document of its own: the adoption report with the result schema's version in front, and what
 * `--push` or `--rollback` changed on the remote. Its schema is `adoptResultSchema`, one of the
 * documents `stainlex schema --result` accepts.
 */
export interface IAdoptJsonReport extends IAdoptionReport {
  /** The result schema's version, `cliResultSchemaVersion`. */
  schemaVersion: number;
  /** What `--push` sent; `null` without `--push`, or when it stopped. */
  push: IAdoptJsonPush | null;
  /** What `--rollback` reverted after a push; `null` otherwise. */
  rollback: IAdoptJsonRollback | null;
}
