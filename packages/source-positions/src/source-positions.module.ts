import type { ISourcePositionsModule } from './interfaces/i-source-positions-module.js';
import { YamlSourceService } from './services/yaml-source.service.js';

/**
 * Wires the source-positions package for the composition root.
 *
 * @returns the YAML source service. It is stateless, so one instance serves the whole run.
 * @remarks
 * There is no dependency-injection framework; `packages/core` calls this once and hands the
 * service to the packages that parse YAML (config and openapi).
 */
export function createSourcePositionsModule(): ISourcePositionsModule {
  return { yamlSourceService: new YamlSourceService() };
}
