import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

/** Git by absolute path, so it runs under the isolated environment a request carries, with no `PATH`. */
export const gitExecutable = join(
  spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim(),
  'git',
);

/**
 * Runs each request with `spawnSync` and the request's own environment, so a spec reads a scratch
 * repository through the real `GitRepositoryService`. Core's `ChildProcessService` is the production
 * runner; release cannot import core, as repo cannot.
 */
export class SpawnProcessRunner implements IProcessRunner {
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    const child = spawnSync(request.command, request.args, {
      cwd: request.cwd,
      env: { ...request.environment },
      input: request.stdin,
      encoding: 'utf8',
    });
    return Promise.resolve({
      exitCode: child.status,
      signal: child.signal,
      timedOut: false,
      spawnError: child.error?.message ?? null,
      stdout: child.stdout,
      stderr: child.stderr,
      output: child.stdout + child.stderr,
      outputHead: child.stdout + child.stderr,
      outputChars: child.stdout.length + child.stderr.length,
      isOutputCut: false,
    });
  }
}
