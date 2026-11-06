import type { EditionSwitch } from '../enums/edition-switch.enum.js';

/**
 * A value an opt-out key can hold: a boolean flag, or a named choice such as `yarn` or `v1`.
 */
export type EditionOptOutValue = string | boolean;

/**
 * One row of the edition registry: an edition, the behaviours it switches on, and the config key
 * that switches them back off.
 *
 * @remarks
 * Rows of one scope are listed oldest first. An edition includes every switch of the older editions
 * in its scope, so the position in the registry is the only ordering `EditionService` uses.
 */
export interface IEditionDefinition {
  /** The edition as written in `stainless.yml`: `2026-01-30`, or `typescript.2025-10-10` for a target. */
  edition: string;
  /** `topLevelEditionScope` for a top-level edition, otherwise the target name (`typescript`). */
  scope: string;
  /** The behaviours this edition switches on. Empty for an edition with no functional change. */
  switchesOn: readonly EditionSwitch[];
  /** The key path that opts out of this edition's behaviour, or `null` when none is documented. */
  optOutKeyPath: string | null;
  /**
   * The values of `optOutKeyPath` that opt out; the key holding any other value, or absent, does
   * not.
   *
   * @remarks
   * Empty when `optOutKeyPath` is `null`.
   */
  optOutValues: readonly EditionOptOutValue[];
  /**
   * Whether what this edition changes is confirmed by a cited source.
   *
   * @remarks
   * `false` means the edition is known but its changes are UNCONFIRMED (D38): using it raises
   * `Config/UnverifiedEdition`, because stainlex cannot say what behaviour it asked for.
   */
  isVerified: boolean;
}
