import type { ILoadedScenario } from '@stainlex/conformance';

/**
 * One replay of a scenario under one of the driver's run variants (M5 task 402; unconfirmed name).
 */
export interface IScenarioVariantRun {
  /**
   * The scenario; its `id` carries the `@<buildVariant>/<runVariant>` suffix when the driver has
   * more than one build or run variant, so its result and its `runs/` folder are its own.
   */
  loaded: ILoadedScenario;
  /** The run variant, one of the driver's `runVariants`. */
  runVariant: string;
}
