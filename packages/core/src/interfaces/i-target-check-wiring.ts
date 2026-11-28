import type { CheckCommandRunnerService } from '../services/check-command-runner.service.js';
import type { ChildProcessService } from '../services/child-process.service.js';

/**
 * What the composition root hands the target checks' wiring: the services they share with the rest
 * of the pipeline.
 */
export interface ITargetCheckWiring {
  /** Runs each lint and test command, and finds the toolchain in stainlex's own installation. */
  checkCommandRunnerService: CheckCommandRunnerService;
  /**
   * Runs the README block check's compiler and launches the mock server, so `stop` and `kill` reach
   * them.
   */
  childProcessService: ChildProcessService;
  /**
   * Names the `node_modules` directory `STAINLEX_TOOLCHAIN_NODE_MODULES` names, which the mock server
   * searches for Prism first, or `null` when it is unset. Asked at each start, because the action
   * names the directory only once it has installed the toolchain.
   */
  resolveToolchainModulesDirectory: () => string | null;
}
