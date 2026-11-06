import type { YamlSourceService } from '@stainlex/source-positions';
import { Ajv } from 'ajv';

import type { IConformanceModule } from './interfaces/i-conformance-module.js';
import { ScenarioConsistencyService } from './services/scenario-consistency.service.js';
import { NodeScriptedServer } from './services/node.scripted-server.js';
import { PerformanceClock } from './services/performance.clock.js';
import { OutcomeComparisonService } from './services/outcome-comparison.service.js';
import { RequestLogComparisonService } from './services/request-log-comparison.service.js';
import { ValueMatcherService } from './services/value-matcher.service.js';
import { ScenarioLoaderService } from './services/scenario-loader.service.js';

/**
 * Wires the conformance package for the composition root.
 *
 * @param yamlSourceService - the run's YAML parser, so scenario positions follow the same rules as the
 *   config's and the spec's.
 * @returns the scenario loader, the scripted server and the request-log comparison. None holds state
 *   between calls: each load reads afresh, each `start` gets its own server, queues and log, and each
 *   comparison reads only its arguments, so one instance of each serves the whole run.
 * @remarks
 * One Ajv instance compiles the scenario schema once, at wiring time. It stops at the first error,
 * because the loader refuses a file at its first fault, and needs no union types, because the schema
 * has none. The scripted server stamps requests with `performance.now()`. The value matcher is shared by the
 * request and outcome halves of the comparison. A later task adds the scenario runner here.
 */
export function createConformanceModule(yamlSourceService: YamlSourceService): IConformanceModule {
  const ajv = new Ajv();
  const valueMatcherService = new ValueMatcherService();
  return {
    scenarioLoaderService: new ScenarioLoaderService(
      yamlSourceService,
      ajv,
      new ScenarioConsistencyService(),
    ),
    scriptedServer: new NodeScriptedServer(new PerformanceClock()),
    requestLogComparisonService: new RequestLogComparisonService(
      valueMatcherService,
      new OutcomeComparisonService(valueMatcherService),
    ),
  };
}
