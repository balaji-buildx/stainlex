import type { IAdoptionReport } from '@stainlex/core';

/**
 * What `stainlex adopt --format json` prints (F46, F42).
 *
 * @remarks
 * A document of its own: the adoption report with the result schema's version in front. Its schema
 * is `adoptResultSchema`, one of the documents `stainlex schema --result` accepts.
 */
export interface IAdoptJsonReport extends IAdoptionReport {
  /** The result schema's version, `cliResultSchemaVersion`. */
  schemaVersion: number;
}
