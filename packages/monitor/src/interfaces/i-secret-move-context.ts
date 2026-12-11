import type { IImportItem } from './i-import-item.js';
import type { IKeptValue } from './i-kept-value.js';
import type { IMovedSecret } from './i-moved-secret.js';

/**
 * The working state of one `ImportSecretService.moveSecrets` call. It lives only for the call and is never
 * returned, because `namesByValue` holds the secret values.
 */
export interface ISecretMoveContext {
  /** The check file's name, the `<TEST>` of a path-derived environment name. */
  testName: string;
  /** The environment name each moved value took, so one value keeps one name. */
  namesByValue: Map<string, string>;
  /** Every environment name taken so far, so a second value under a name gets `_2`. */
  takenNames: Set<string>;
  /** The replacements so far. */
  movedSecrets: IMovedSecret[];
  /** The values kept for review so far. */
  keptValues: IKeptValue[];
  /** The import items so far. */
  items: IImportItem[];
}
