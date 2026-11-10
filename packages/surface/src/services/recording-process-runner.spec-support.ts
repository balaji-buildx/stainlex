import { type ExecFileException, execFile } from 'node:child_process';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

/**
 * Reads how a child ended from `execFile`'s error.
 *
 * @param error - the error, or `null` when the child exited with `0`.
 * @returns the exit code, or `null` when the child did not start or was signalled.
 */
function toExitCode(error: ExecFileException | null): number | null {
  if (error === null) {
    return 0;
  }
  return typeof error.code === 'number' ? error.code : null;
}

/**
 * Runs each request with `execFile`, on top of the test process's own environment, and records it.
 * It runs asynchronously, so a slow command (a cold `go run`) never blocks the test worker's reporting.
 * Core's `ChildProcessService` is the production runner; surface cannot import core, as repo cannot.
 */
export class RecordingProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    return new Promise((resolve) => {
      execFile(
        request.command,
        [...request.args],
        {
          cwd: request.cwd,
          env: { ...process.env, ...request.environment },
          encoding: 'utf8',
          maxBuffer: request.outputLimitChars,
        },
        (error, stdout, stderr) => {
          const exitCode = toExitCode(error);
          resolve({
            exitCode,
            signal: error?.signal ?? null,
            timedOut: false,
            spawnError: exitCode === null ? (error?.message ?? null) : null,
            stdout,
            stderr,
            output: stdout + stderr,
            outputHead: stdout + stderr,
            outputChars: stdout.length + stderr.length,
            isOutputCut: false,
          });
        },
      );
    });
  }
}
