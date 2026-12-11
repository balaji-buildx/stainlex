import type { IClientOptionModel } from '@stainlex/sdk-model';

import type { IVariableScope } from './i-variable-scope.js';

/**
 * What reading one security alternative's credentials works over (F11).
 */
export interface ICredentialRead {
  /** The client's options, which name the environment variables. */
  options: readonly IClientOptionModel[];
  /** The run's variables and environment. */
  scope: IVariableScope;
  /** What no source held, as `env.NAME`; filled as the alternative is read. */
  missing: string[];
}
