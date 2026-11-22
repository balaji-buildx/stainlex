import type { IMockServerModule } from './interfaces/i-mock-server-module.js';
import type { IProcessLauncher } from './ports/process-launcher.port.js';
import { PrismMockServer } from './services/prism.mock-server.js';

/**
 * Wires the mock-server package: constructs its adapter and hands it to the composition root.
 *
 * @param processLauncher - starts Prism's process. The composition root binds it to its one
 *   child-process service, so `stop` and `kill` reach every Prism with its process tree (G47-I6).
 * @param resolveModulesDirectory - names a `node_modules` directory searched for Prism first, or
 *   `null`; asked at each start.
 * @returns the Prism-backed mock server. It holds no state between starts, so one instance serves
 *   the whole run, and every start launches its own process.
 * @remarks
 * Prism and its spec path are the adapter's only other inputs, and the spec path arrives with each
 * `start` call.
 */
export function createMockServerModule(
  processLauncher: IProcessLauncher,
  resolveModulesDirectory: () => string | null = () => null,
): IMockServerModule {
  return { mockServer: new PrismMockServer(processLauncher, resolveModulesDirectory) };
}
