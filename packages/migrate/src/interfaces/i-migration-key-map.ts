import type { IExtensionDefinition, IHonouredExtension } from '@stainlex/sdk-model';

import type { IHonouredLocalKey } from './i-honoured-local-key.js';
import type { IMigrationRename } from './i-migration-rename.js';

/**
 * What stainlex knows about each key and extension, gathered from the sources that already hold it,
 * grouped because they travel together and the service constructor would otherwise pass the
 * parameter cap.
 */
export interface IMigrationKeyMap {
  /** The keys the key map marks "honoured (local)", with their diagnostics. */
  honouredLocalKeys: readonly IHonouredLocalKey[];
  /** The renames the key map records, besides `targets.node`. */
  renames: readonly IMigrationRename[];
  /** F8's catalogue of extensions. */
  extensionCatalogue: readonly IExtensionDefinition[];
  /** The catalogued extensions stainlex acts on today. */
  honouredExtensions: readonly IHonouredExtension[];
}
