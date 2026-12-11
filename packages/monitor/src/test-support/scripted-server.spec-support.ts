import { createConformanceModule, type IScriptedServer } from '@stainlex/conformance';
import { createSourcePositionsModule } from '@stainlex/source-positions';

/**
 * Builds conformance's `NodeScriptedServer`, the fake every monitor spec answers HTTP from (a check's target, Slack,
 * Runscope), for specs in packages that do not depend on `@stainlex/conformance` themselves.
 *
 * @returns the scripted server; each `start` serves its routes on a loopback port.
 */
export function createScriptedServer(): IScriptedServer {
  return createConformanceModule(createSourcePositionsModule().yamlSourceService, {
    run: () => Promise.reject(new Error('a scripted server runs no driver')),
  }).scriptedServer;
}
