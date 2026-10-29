import type { IMockServerHandle } from '../interfaces/i-mock-server-handle.js';

/**
 * Starts the HTTP mock server a generated SDK's endpoint tests run against (F35).
 *
 * @remarks
 * A port so the build can be given a different server later without changing the pipeline: Prism
 * today, a stainlex-native mock when one exists (D11).
 */
export interface IMockServer {
  /**
   * Starts a mock server for a spec and waits until it answers requests.
   *
   * @param specPath - the OpenAPI spec file to serve.
   * @param port - the port to listen on, on `127.0.0.1`.
   * @returns the running server.
   * @throws MockServerStartException when it does not answer within the start-up limit.
   */
  start(specPath: string, port: number): Promise<IMockServerHandle>;

  /**
   * Kills, at once and synchronously, every server this adapter started that is still running,
   * including one still starting up.
   *
   * @remarks
   * The emergency path for a second interrupt, when stainlex is about to exit and cannot wait for
   * {@link IMockServerHandle.stop}: no server may outlive stainlex holding its port.
   */
  killAll(): void;
}
