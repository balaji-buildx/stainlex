import type { HonouredExtensionScope } from '../enums/honoured-extension-scope.enum.js';

/**
 * A catalogued extension stainlex honours, and where it takes effect.
 */
export interface IHonouredExtension {
  /** The extension, for example `x-stainless-model`. */
  name: string;
  /** Where it takes effect; anywhere else it is reported as not yet honoured. */
  scope: HonouredExtensionScope;
  /**
   * The feature and milestone that own its placements and values outside {@link scope}, named in
   * that `Config/NotYetHonoured`, when they are not its catalogue owner; for example `F8 (phase 2)`.
   */
  remainingOwner?: string;
}
