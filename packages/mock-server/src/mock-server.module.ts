import type { IMockServerModule } from './interfaces/i-mock-server-module.js';
import { PrismMockServer } from './services/prism.mock-server.js';

/**
 * Wires the mock-server package: constructs its adapter and hands it to the composition root.
 *
 * @returns the Prism-backed mock server. It holds no state between starts, so one instance serves
 *   the whole run, and every start spawns its own process.
 * @remarks
 * Takes no collaborators: Prism and its spec path are the only inputs, and the spec path arrives
 * with each `start` call.
 */
export function createMockServerModule(): IMockServerModule {
  return { mockServer: new PrismMockServer() };
}
