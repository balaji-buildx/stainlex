import type { YamlSourceService } from '@stainlex/source-positions';
import { Ajv } from 'ajv';

import type { IConformanceModule } from './interfaces/i-conformance-module.js';
import { ScenarioConsistencyService } from './services/scenario-consistency.service.js';
import { ScenarioLoaderService } from './services/scenario-loader.service.js';

/**
 * Wires the conformance package for the composition root.
 *
 * @param yamlSourceService - the run's YAML parser, so scenario positions follow the same rules as the
 *   config's and the spec's.
 * @returns the scenario loader. It holds no state between loads, so one instance serves the whole run.
 * @remarks
 * One Ajv instance compiles the scenario schema once, at wiring time. It stops at the first error,
 * because the loader refuses a file at its first fault, and needs no union types, because the schema
 * has none. Later tasks add the scripted server and the
 * scenario runner here.
 */
export function createConformanceModule(yamlSourceService: YamlSourceService): IConformanceModule {
  const ajv = new Ajv();
  return {
    scenarioLoaderService: new ScenarioLoaderService(
      yamlSourceService,
      ajv,
      new ScenarioConsistencyService(),
    ),
  };
}
