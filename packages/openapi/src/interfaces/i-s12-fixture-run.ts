import type { IJsonObject } from '@stainlex/config';

/**
 * What running one transforms example's fixture produced (F5 acceptance 5).
 */
export interface IS12FixtureRun {
  /** The bundled document after the transforms, or `null` when the spec did not load. */
  data: IJsonObject | null;
  /** The code of every finding the run raised, in order. */
  codes: readonly string[];
}
