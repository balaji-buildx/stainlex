import type { IGoModuleIdentity } from './i-go-module-identity.js';
import type { IGoTypeContext } from './i-go-type-context.js';

/**
 * What every file of one Go SDK is written from: the model, its module, and the values resolved
 * from it once.
 */
export interface IGoSdkContext extends IGoModuleIdentity, IGoTypeContext {
  /** The header a generated (bannered) file starts with: `settings.file_header`, then the generated line. */
  header: string;
}
