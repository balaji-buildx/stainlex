import type { IOrganizationConfig } from './i-organization-config.js';
import type { ITargetsConfig } from './i-targets-config.js';

/**
 * A validated `stainless.yml`, typed as far as M0 models it.
 *
 * @remarks
 * The schema bound to this interface allows any other key, so a real customer file always
 * validates (F2 acceptance 1). Whether such a key is documented or honoured is decided by
 * `KeyOwnershipRegistryService` and `UnhonouredKeyReportService`, never by the schema. Later
 * features extend this interface and its schema as they read more keys.
 */
export interface IStainlessConfig {
  /** Who publishes the API. */
  readonly organization: IOrganizationConfig;
  /** The SDKs to generate. */
  readonly targets?: ITargetsConfig;
}
