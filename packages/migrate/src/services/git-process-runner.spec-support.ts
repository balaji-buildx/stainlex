import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

/**
 * Git by absolute path, so it runs with an environment holding only what each call sets: nothing a
 * git hook exported (`GIT_DIR` under the pre-push `pnpm check`) can reach it.
 */
export const gitExecutable = join(
  spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout.trim(),
  'git',
);

/**
 * Runs each request with `spawnSync` and gives the child exactly the request's environment. Core's
 * `ChildProcessService` is the production runner; migrate cannot import core, as repo cannot.
 */
export class SpawnProcessRunner implements IProcessRunner {
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    const child = spawnSync(request.command, request.args, {
      cwd: request.cwd,
      env: { ...request.environment },
      input: request.stdin,
      encoding: 'utf8',
    });
    // A child that never started has no output streams, whatever the types say.
    const didStart = child.error === undefined;
    const stdout = didStart ? child.stdout : '';
    const stderr = didStart ? child.stderr : '';
    return Promise.resolve({
      exitCode: child.status,
      signal: child.signal,
      timedOut: false,
      spawnError: child.error?.message ?? null,
      stdout,
      stderr,
      output: stdout + stderr,
      outputHead: stdout + stderr,
      outputChars: stdout.length + stderr.length,
      isOutputCut: false,
    });
  }
}
