import type { IImportItem } from './i-import-item.js';
import type { IKeptValue } from './i-kept-value.js';
import type { IMovedSecret } from './i-moved-secret.js';

/**
 * The working state of one `ImportSecretService.moveSecrets` call. Only `secretNames` leaves the call, as
 * `ISecretMoveOutcome.secretNames`, because it holds the secret values.
 */
export interface ISecretMoveContext {
  /** The check file's name, the `<TEST>` of a path-derived environment name. */
  testName: string;
  /** The environment name of each secret value, those of earlier checks first, so one value keeps one name. */
  secretNames: Map<string, string>;
  /** Every environment name taken: earlier checks' and each `{{env.NAME}}` already in the files. */
  takenNames: Set<string>;
  /** The replacements so far. */
  movedSecrets: IMovedSecret[];
  /** The import items so far. */
  items: IImportItem[];
  /** The well-known header values kept only because they are exempt from the entropy test, listed for review. */
  exemptValues: IKeptValue[];
}
