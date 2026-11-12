import type { IDeprecatedKey } from '@stainlex/config';

/**
 * A key the key map records as renamed, with the diagnostic it raises.
 */
export interface IMigrationRename extends IDeprecatedKey {
  /** The diagnostic code the rename raises. */
  diagnosticCode: string;
}
