import type { IScriptedServer } from '../ports/scripted-server.port.js';
import type { RequestLogComparisonService } from '../services/request-log-comparison.service.js';
import type { ScenarioLoaderService } from '../services/scenario-loader.service.js';
import type { ScenarioRunService } from '../services/scenario-run.service.js';

/**
 * The services the conformance package wires up, handed to the composition root.
 */
export interface IConformanceModule {
  /** Reads, validates and cross-checks every scenario. */
  scenarioLoaderService: ScenarioLoaderService;
  /** Runs one scenario against a target's driver and decides whether it passed. */
  scenarioRunService: ScenarioRunService;
  /** Starts the recording server each scenario's calls run against. */
  scriptedServer: IScriptedServer;
  /** Compares what the server recorded and the driver reported against a scenario's expectation. */
  requestLogComparisonService: RequestLogComparisonService;
}
