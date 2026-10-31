import type { HonouredExtensionScope } from '../enums/honoured-extension-scope.enum.js';

/**
 * A catalogued extension stainlex honours, and where it takes effect.
 */
export interface IHonouredExtension {
  /** The extension, for example `x-stainless-model`. */
  name: string;
  /** Where it takes effect; anywhere else it is reported as not yet honoured. */
  scope: HonouredExtensionScope;
}
