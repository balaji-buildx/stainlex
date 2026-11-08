import type { IScriptedRoute } from '../interfaces/i-scripted-route.js';
import type { IScriptedServerHandle } from '../interfaces/i-scripted-server-handle.js';

/**
 * Starts the deterministic recording server a conformance scenario's calls run against (F20).
 *
 * @remarks
 * A port so the scenario runner depends on what the server does, not on `node:http`. The adapter is
 * `NodeScriptedServer`.
 */
export interface IScriptedServer {
  /**
   * Starts a server on `127.0.0.1` at an ephemeral port that answers each route with its scripted
   * responses, in order, and records every request it receives.
   *
   * @param routes - the scenario's routes. They are read, never changed, so one scenario can run again.
   * @returns the running server, once it is listening.
   */
  start(routes: readonly IScriptedRoute[]): Promise<IScriptedServerHandle>;
}
