import type { IMonitorWorkerEnv } from './i-monitor-worker-env.js';
import type { IWorkersExecutionContext } from './i-workers-execution-context.js';
import type { IWorkersScheduledController } from './i-workers-scheduled-controller.js';

/**
 * A module Worker with a cron trigger (F48, M16 appendix §A.4, facts G10): the default export of the Workers runtime.
 */
export interface IWorkersScheduledModule {
  /**
   * Answers one cron trigger: runs the bundle's due checks once, kept alive through `context.waitUntil`.
   *
   * @param controller - the trigger that fired; unread.
   * @param env - the Worker's bindings and variables.
   * @param context - keeps the run alive.
   */
  scheduled(
    controller: IWorkersScheduledController,
    env: IMonitorWorkerEnv,
    context: IWorkersExecutionContext,
  ): void;
}
