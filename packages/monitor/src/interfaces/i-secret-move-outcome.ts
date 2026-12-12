import type { IImportItem } from './i-import-item.js';
import type { IKeptValue } from './i-kept-value.js';
import type { IMonitorCheckFile } from './i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from './i-monitor-environments-file.js';
import type { IMovedSecret } from './i-moved-secret.js';

/** What `ImportSecretService.moveSecrets` returns: the two files with no secret left in them, and what moved. */
export interface ISecretMoveOutcome {
  /** The check file, every occurrence of each secret value replaced by `{{env.NAME}}`. */
  file: IMonitorCheckFile;
  /** The environments file, likewise. */
  environments: IMonitorEnvironmentsFile;
  /** Every replacement, in file order (check file first); names and places, never values. */
  movedSecrets: readonly IMovedSecret[];
  /** The plain `variables` values and base URLs left as written, listed for review. */
  keptValues: readonly IKeptValue[];
  /** One `withChanges` import item per replacement, whose action names the variable to set. */
  items: readonly IImportItem[];
  /**
   * Every secret value moved so far, this check's and the earlier ones', with its environment name. It HOLDS THE
   * VALUES: pass it to the next `moveSecrets` call of the bucket and never write, print or log it.
   */
  secretNames: ReadonlyMap<string, string>;
}
