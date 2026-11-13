import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { ToolchainKind } from '@stainlex/writer-kit';
import {
  type IDriverRunner,
  type IDriverRunOutcome,
  type IDriverRunRequest,
  runsDirectoryName,
} from '@stainlex/conformance';

import { resolveRuntimeLaunchArguments } from '../constants/runtime-launch-arguments.constant.js';
import { toToolEnvironment } from '../constants/tool-environment.constant.js';
import type { ChildProcessService } from './child-process.service.js';

/**
 * How much of a driver's output is kept, from the end: enough to explain a failure that has no
 * report.
 */
const driverOutputLimitChars = 2000;

/**
 * Core's `IDriverRunner` adapter: runs a conformance driver through the one `ChildProcessService`
 * (F20, D70).
 *
 * @remarks
 * - Per run, it writes `<directory>/runs/<runKey>/input.json`, then runs `request.executable` with its
 *   launch arguments (Deno's `run` and scoped permissions; none for Node and Bun), the driver's
 *   script, its arguments, and the input and report paths, in the fixture root.
 * - A `builtBinary` command is the executable itself (ON-11): no launch arguments and no script
 *   precede its arguments and the two paths.
 * - The child is isolated: its environment is the run command's own `env`, then the scenario's
 *   `client.env` over it, plus only what Node needs to start (D70 layer 4), so no proxy or
 *   `NODE_OPTIONS` of stainlex's reaches it.
 * - It is no third spawn path: the run goes through `ChildProcessService.run()`, so `stop` and `kill`
 *   reach a driver as they reach a check command.
 * - A driver that cannot start, or is refused because stainlex is stopping, is an outcome with no
 *   exit code and the reason as its excerpt, never a rejection.
 * - The run's files are left in place for whoever reads a failure; the conformance runner clears
 *   `runs/` before each fixture's scenarios.
 */
export class ChildProcessDriverRunner implements IDriverRunner {
  /**
   * @param childProcessService - the one service that runs every child stainlex starts.
   */
  constructor(private readonly childProcessService: ChildProcessService) {}

  /** {@inheritDoc IDriverRunner.run} */
  async run(request: IDriverRunRequest): Promise<IDriverRunOutcome> {
    const runDirectory = join(request.directory, runsDirectoryName, request.runKey);
    const inputPath = join(runDirectory, 'input.json');
    const reportPath = join(runDirectory, 'report.json');
    await mkdir(runDirectory, { recursive: true });
    await writeFile(inputPath, `${JSON.stringify(request.input, null, 2)}\n`, 'utf8');
    const { command } = request;
    const launchPrefix =
      command.toolchain === ToolchainKind.builtBinary
        ? []
        : [...resolveRuntimeLaunchArguments(request, runDirectory), command.command];
    const outcome = await this.childProcessService.run({
      command: request.executable,
      args: [...launchPrefix, ...command.args, inputPath, reportPath],
      cwd: request.directory,
      environment: { ...toToolEnvironment(command), ...request.environment },
      timeoutMs: request.timeoutMs,
      outputLimitChars: driverOutputLimitChars,
      isEnvironmentIsolated: true,
    });
    const { spawnError } = outcome;
    return {
      reportText: existsSync(reportPath) ? await readFile(reportPath, 'utf8') : null,
      exitCode: spawnError === null ? outcome.exitCode : null,
      isTimedOut: outcome.timedOut,
      outputExcerpt: spawnError ?? outcome.output,
    };
  }
}
