import type { ArrayFormat, IModelDefinition } from '@stainlex/sdk-model';

/**
 * What a method's scope check reads besides the method. Unconfirmed name.
 */
export interface IMethodScopeContext {
  /** The client's security scheme names, sorted: what every written method must require. */
  schemeNames: readonly string[];
  /** The models the writer writes, by name, which a method's response must be one of. */
  modelsByName: ReadonlyMap<string, IModelDefinition>;
  /** The SDK's multipart array format, which a method's upload is written with. */
  arrayFormat: ArrayFormat;
}
