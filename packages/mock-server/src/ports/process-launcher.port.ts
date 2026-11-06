import type { ILaunchRequest } from '../interfaces/i-launch-request.js';
import type { ILaunchedProcess } from '../interfaces/i-launched-process.js';

/**
 * Starts a long-running process, such as Prism, and hands back the means to hear and stop it.
 *
 * @remarks
 * A port so every process stainlex starts goes through one process service, which the composition
 * root binds here (`ChildProcessService` in `@stainlex/core`): it tracks each process until it exits,
 * so an interrupted run's `stop` and `kill` reach a mock server too, and kills it with its whole
 * process tree (G47-I6). The mock-server package itself spawns nothing.
 */
export interface IProcessLauncher {
  /**
   * Starts a process and returns at once, without waiting for it to be ready.
   *
   * @param request - the executable, its arguments, directory and environment.
   * @returns the running process. It never throws: a process that cannot start, or is refused
   *   because stainlex is stopping, is returned already exited, with the reason sent to its output.
   */
  launch(request: ILaunchRequest): ILaunchedProcess;
}
