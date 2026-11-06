import type { ScenarioLoaderService } from '../services/scenario-loader.service.js';

/**
 * The services the conformance package wires up, handed to the composition root.
 */
export interface IConformanceModule {
  /** Reads, validates and cross-checks every scenario. */
  scenarioLoaderService: ScenarioLoaderService;
}
