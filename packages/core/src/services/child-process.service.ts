import { type ChildProcess, spawn } from 'node:child_process';

import type { IChildProcessOutcome } from '../interfaces/i-child-process-outcome.js';
import type { IChildProcessRequest } from '../interfaces/i-child-process-request.js';
import type { EnvService } from './env.service.js';

/** Windows has no process groups to signal, so its process tree is killed with `taskkill /T`. */
const isWindows = process.platform === 'win32';

/**
 * Runs child processes to completion, never past a time limit, and never leaves one behind.
 *
 * @remarks
 * - The executable is spawned directly, never through a shell, so arguments are passed as given
 *   on every platform and paths may contain spaces.
 * - Output is read asynchronously as it arrives, so a child that prints a lot can never block on a
 *   full pipe.
 * - On timeout the whole process tree is killed, not just the child: a test runner such as Jest
 *   starts workers, and killing only the parent would orphan them. On POSIX the child leads its own
 *   process group, which is signalled as a whole; on Windows `taskkill /T /F` walks the tree.
 */
export class ChildProcessService {
  /**
   * @param envService - builds each child's environment.
   */
  constructor(private readonly envService: EnvService) {}

  /**
   * Runs one child process.
   *
   * @param request - the executable, its arguments, directory, environment and time limit.
   * @returns how it ended and everything it printed. It never rejects: a child that cannot start
   *   resolves with `spawnError` set.
   */
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    return new Promise((resolve) => {
      const child = spawn(request.command, [...request.args], {
        cwd: request.cwd,
        env: this.envService.resolveChildEnvironment(request.environment),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        detached: !isWindows,
      });
      const outcome: IChildProcessOutcome = {
        exitCode: null,
        signal: null,
        timedOut: false,
        spawnError: null,
        stdout: '',
        stderr: '',
        output: '',
      };
      child.stdout.on('data', (chunk: Buffer) => {
        outcome.stdout += chunk.toString('utf8');
        outcome.output += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        outcome.stderr += chunk.toString('utf8');
        outcome.output += chunk.toString('utf8');
      });
      const timer = setTimeout(() => {
        outcome.timedOut = true;
        this.killTree(child);
      }, request.timeoutMs);
      child.once('error', (error: Error) => {
        clearTimeout(timer);
        resolve({ ...outcome, spawnError: error.message });
      });
      child.once('close', (exitCode, signal) => {
        clearTimeout(timer);
        resolve({ ...outcome, exitCode, signal });
      });
    });
  }

  /**
   * Kills a child and every process it started.
   *
   * @remarks
   * On Windows `taskkill` needs the parent alive to find its descendants, so the child itself is
   * killed only once `taskkill` has finished, as a fallback. A process that has already exited is
   * not an error.
   */
  private killTree(child: ChildProcess): void {
    const { pid } = child;
    if (pid === undefined) {
      return;
    }
    if (isWindows) {
      const killFallback = (): boolean => child.kill('SIGKILL');
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
        .once('error', killFallback)
        .once('close', killFallback);
      return;
    }
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {
      child.kill('SIGKILL');
    }
  }
}
