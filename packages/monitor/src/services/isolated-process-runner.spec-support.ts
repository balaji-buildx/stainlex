import { type ExecFileException, execFile } from 'node:child_process';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

/** The most a child may print before `execFile` stops it; far above the sandbox's own cap, which this runner applies. */
const maxBufferBytes = 16 * 1024 * 1024;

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

/** How a child ended, the part of core's outcome `execFile`'s error decides. */
type ChildTermination = Pick<
  IChildProcessOutcome,
  'exitCode' | 'signal' | 'timedOut' | 'spawnError'
>;

/**
 * Reads how a child ended from `execFile`'s error.
 *
 * @param error - `execFile`'s error, or `null` on exit `0`.
 * @returns the exit code, the signal, whether it was killed at its time limit, and why it did not start.
 */
function toTermination(error: ExecFileException | null): ChildTermination {
  if (error === null) {
    return { exitCode: 0, signal: null, timedOut: false, spawnError: null };
  }
  const timedOut = error.killed === true;
  const exitCode = timedOut ? null : toExitCode(error);
  return {
    exitCode,
    signal: error.signal ?? null,
    timedOut,
    spawnError: exitCode === null && !timedOut ? error.message : null,
  };
}

/**
 * Builds core's outcome shape from what `execFile` reported.
 *
 * @param error - `execFile`'s error, or `null` on exit `0`.
 * @param stdout - what the child wrote to stdout.
 * @param stderr - what the child wrote to stderr.
 * @param limit - the most characters kept of each stream, from the end.
 * @returns the outcome.
 */
function toOutcome(
  error: ExecFileException | null,
  stdout: string,
  stderr: string,
  limit: number,
): IChildProcessOutcome {
  const output = stdout + stderr;
  return {
    ...toTermination(error),
    stdout: stdout.slice(-limit),
    stderr: stderr.slice(-limit),
    output: output.slice(-limit),
    outputHead: output.slice(0, limit),
    outputChars: output.length,
    isOutputCut: stdout.length > limit || stderr.length > limit,
  };
}

/**
 * Runs each request with `execFile` and records it, for the sandbox specs (F48, tasks 957 and 958). Core's
 * `ChildProcessService` is the production runner; the monitor cannot import core, as surface cannot.
 *
 * @remarks
 * Stricter than core on isolation: the child gets exactly the request's `environment`, without the `PATH`,
 * `SYSTEMROOT`, `TEMP` and `TMP` core keeps, so the specs also show Deno needs none of them. Output is kept from the
 * end, at most `outputLimitChars` of each stream, as core keeps it.
 */
export class IsolatedProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    return new Promise((resolve) => {
      const child = execFile(
        request.command,
        [...request.args],
        {
          cwd: request.cwd,
          env: { ...request.environment },
          encoding: 'utf8',
          timeout: request.timeoutMs,
          maxBuffer: maxBufferBytes,
        },
        (error, stdout, stderr) => {
          resolve(toOutcome(error, stdout, stderr, request.outputLimitChars));
        },
      );
      child.stdin?.end(request.stdin ?? '');
    });
  }
}
