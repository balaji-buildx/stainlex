import type { IConfigLocation } from '@stainlex/diagnostics';

import type { IKeyPositionIndex } from './i-key-position-index.js';

/**
 * A config file loaded but not yet validated.
 */
export interface IConfigDocument {
  /** The file, as the caller named it. */
  path: string;
  /** The bytes exactly as read, BOM included, for `.stats.yml`'s `config_hash`. */
  rawBytes: Uint8Array;
  /**
   * The parsed data, or `null` for an empty document.
   *
   * @remarks
   * `unknown` until `ConfigValidationService` checks it against the schema.
   */
  data: unknown;
  /** Where each key sits. */
  positions: IKeyPositionIndex;
  /**
   * Every key repeated within its mapping, at its repeated occurrence.
   *
   * @remarks
   * Carried here because loading has no collector; validation raises `Config/DuplicateKey` for each.
   */
  duplicateKeys: readonly IConfigLocation[];
}
