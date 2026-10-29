import type { IMockServer } from '../ports/mock-server.port.js';

/**
 * The services the mock-server package wires up, handed to the composition root.
 */
export interface IMockServerModule {
  /** The mock server the generated SDK's endpoint tests run against. */
  mockServer: IMockServer;
}
