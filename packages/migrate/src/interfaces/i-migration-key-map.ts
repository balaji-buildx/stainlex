import type { IExtensionDefinition, IHonouredExtension } from '@stainlex/sdk-model';

import type { IMigrationRename } from './i-migration-rename.js';

/**
 * What stainlex knows about each key and extension, gathered from the sources that already hold it,
 * grouped because they travel together and the service constructor would otherwise pass the
 * parameter cap.
 */
export interface IMigrationKeyMap {
  /** The key patterns stainlex honours today (`honouredKeys`). */
  honouredKeys: readonly string[];
  /** The keys the key map marks "honoured (local)". */
  honouredLocalKeys: readonly string[];
  /** The renames the key map records, besides `targets.node`. */
  renames: readonly IMigrationRename[];
  /** F8's catalogue of extensions. */
  extensionCatalogue: readonly IExtensionDefinition[];
  /** The catalogued extensions stainlex acts on today. */
  honouredExtensions: readonly IHonouredExtension[];
}
