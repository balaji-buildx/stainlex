import type { YamlSourceService } from '@stainlex/source-positions';
import { Ajv } from 'ajv';

import type { IConformanceModule } from './interfaces/i-conformance-module.js';
import type { IDriverRunner } from './ports/driver-runner.port.js';
import { NodeScriptedServer } from './services/node.scripted-server.js';
import { PerformanceClock } from './services/performance.clock.js';
import { OutcomeComparisonService } from './services/outcome-comparison.service.js';
import { RequestBodyReaderService } from './services/request-body-reader.service.js';
import { RequestBodyComparisonService } from './services/request-body-comparison.service.js';
import { RequestLogComparisonService } from './services/request-log-comparison.service.js';
import { ScenarioConsistencyService } from './services/scenario-consistency.service.js';
import { ScenarioLoaderService } from './services/scenario-loader.service.js';
import { ScenarioRunService } from './services/scenario-run.service.js';
import { ScriptedResponseWriterService } from './services/scripted-response-writer.service.js';
import { ScriptedServerSessionService } from './services/scripted-server-session.service.js';
import { ScriptedWebSocketService } from './services/scripted-web-socket.service.js';
import { TargetEntryConsistencyService } from './services/target-entry-consistency.service.js';
import { ValueMatcherService } from './services/value-matcher.service.js';

/**
 * Wires the conformance package for the composition root.
 *
 * @param yamlSourceService - the run's YAML parser, so scenario positions follow the same rules as the
 *   config's and the spec's.
 * @param driverRunner - runs a target's conformance driver; core binds it to its child-process
 *   service.
 * @returns the scenario loader, the scenario runner, the scripted server and the request-log
 *   comparison. None holds state between calls: each load reads afresh, each `start` gets its own
 *   server, queues and log, each scenario run starts and stops its own server, and each comparison
 *   reads only its arguments, so one instance of each serves the whole run.
 * @remarks
 * One Ajv instance compiles the scenario and driver report schemas once, at wiring time. It stops at
 * the first error, because the loader refuses a file at its first fault, and needs no union types,
 * because the schema has none. The scripted server stamps requests with `performance.now()`. The
 * value matcher is shared by the request, body and outcome halves of the comparison. The scripted
 * server reads bodies through the request-body reader and writes answers through the response writer. The scenario runner shares the scripted server and
 * the comparison.
 */
export function createConformanceModule(
  yamlSourceService: YamlSourceService,
  driverRunner: IDriverRunner,
): IConformanceModule {
  const ajv = new Ajv();
  const valueMatcherService = new ValueMatcherService();
  const scriptedWebSocketService = new ScriptedWebSocketService();
  const scriptedServer = new NodeScriptedServer(
    new RequestBodyReaderService(),
    new ScriptedResponseWriterService(),
    scriptedWebSocketService,
    new ScriptedServerSessionService(new PerformanceClock(), scriptedWebSocketService),
  );
  const requestLogComparisonService = new RequestLogComparisonService(
    valueMatcherService,
    new OutcomeComparisonService(valueMatcherService),
    new RequestBodyComparisonService(valueMatcherService),
  );
  return {
    scenarioLoaderService: new ScenarioLoaderService(
      yamlSourceService,
      ajv,
      new ScenarioConsistencyService(),
      new TargetEntryConsistencyService(),
    ),
    scenarioRunService: new ScenarioRunService(
      scriptedServer,
      driverRunner,
      requestLogComparisonService,
      ajv,
    ),
    scriptedServer,
    requestLogComparisonService,
  };
}
