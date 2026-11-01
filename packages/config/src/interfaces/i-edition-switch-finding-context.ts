import type { IConfigLocation } from '@stainlex/diagnostics';

import type { IEditionDefinition } from './i-edition-definition.js';

/**
 * What a finding about one edition switch that is on needs to know: the registry row that switches
 * it on, the edition in force, where the finding sits and whether generated output changes.
 */
export interface IEditionSwitchFindingContext {
  /** The registry row whose edition switches the behaviour on, with its opt-out key and values. */
  definition: IEditionDefinition;
  /** The edition in force for the switch's scope, for example `2026-05-06`. */
  activeEdition: string;
  /** The key the finding sits on: the opt-out key when written, else the edition key. */
  location: IConfigLocation | null;
  /** Whether a generated target's output changes with the switch (F2's tiers, G51). */
  isOutputChanged: boolean;
}
