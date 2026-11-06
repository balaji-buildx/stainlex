import type { IScriptedServer } from '../ports/scripted-server.port.js';
import type { ScenarioLoaderService } from '../services/scenario-loader.service.js';

/**
 * The services the conformance package wires up, handed to the composition root.
 */
export interface IConformanceModule {
  /** Reads, validates and cross-checks every scenario. */
  scenarioLoaderService: ScenarioLoaderService;
  /** Starts the recording server each scenario's calls run against. */
  scriptedServer: IScriptedServer;
}
