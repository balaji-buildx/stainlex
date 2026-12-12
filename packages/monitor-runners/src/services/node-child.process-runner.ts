import { type ChildProcess, spawn } from 'node:child_process';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

import { isolatedEnvironmentKeys } from '../constants/isolated-environment-keys.constant.js';
import type { IRunnerEnvironment } from '../ports/runner-environment.port.js';

/**
 * Runs one child process to completion for the Lambda runner (F48, M16 task 1021): the `IProcessRunner` its script
 * sandbox starts Deno through, as core's `ChildProcessService` is on the CLI.
 *
 * @remarks
 * The executable is spawned directly, never through a shell. Only a bounded tail (and head) of the output is kept. A
 * child past its time limit is killed with `SIGKILL`; Deno starts no children of its own, so no process tree is
 * walked. Nothing is tracked for `stopAll`: the function's invocation ends the processes with it.
 */
export class NodeChildProcessRunner implements IProcessRunner {
  /** @param environment - the function's variables, which a child that is not isolated inherits. */
  constructor(private readonly environment: IRunnerEnvironment) {}

  /**
   * Runs one child process.
   *
   * @param request - the executable, its arguments, directory, environment, time limit and output cap.
   * @returns how it ended and the tail of what it printed. It never rejects: a child that cannot start resolves with
   *   `spawnError` set.
   */
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    const outcome: IChildProcessOutcome = {
      exitCode: null,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr: '',
      output: '',
      outputHead: '',
      outputChars: 0,
      isOutputCut: false,
    };
    return new Promise((resolve) => {
      const child = this.spawnChild(request);
      if (typeof child === 'string') {
        resolve({ ...outcome, spawnError: child });
        return;
      }
      child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
        outcome.stdout = keepTail(outcome.stdout + chunk, request.outputLimitChars);
        appendCombinedOutput(outcome, chunk, request.outputLimitChars);
      });
      child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
        outcome.stderr = keepTail(outcome.stderr + chunk, request.outputLimitChars);
        appendCombinedOutput(outcome, chunk, request.outputLimitChars);
      });
      const timer = setTimeout(() => {
        outcome.timedOut = true;
        child.kill('SIGKILL');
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
   * Starts the child with its environment and, when the request has any, its standard input.
   *
   * @param request - the process to start.
   * @returns the child, or why Node refused to start it.
   */
  private spawnChild(request: IChildProcessRequest): ChildProcess | string {
    try {
      const child = spawn(request.command, [...request.args], {
        cwd: request.cwd,
        env: this.resolveChildEnvironment(request),
        stdio: [request.stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      // A child that exits before reading all of its input is not a failure of this write.
      child.stdin?.on('error', () => undefined);
      child.stdin?.end(request.stdin);
      return child;
    } catch (error) {
      return error instanceof Error ? error.message : 'the process could not be started';
    }
  }

  /**
   * Builds a child's whole environment.
   *
   * @param request - the process to start.
   * @returns the request's variables on top of the function's own, or, when isolated, on top of only
   *   {@link isolatedEnvironmentKeys}.
   */
  private resolveChildEnvironment(request: IChildProcessRequest): Record<string, string> {
    const inherited = this.environment.read();
    const kept = request.isEnvironmentIsolated
      ? Object.entries(inherited).filter(([name]) =>
          isolatedEnvironmentKeys.includes(name.toUpperCase()),
        )
      : Object.entries(inherited);
    return { ...Object.fromEntries(kept), ...request.environment };
  }
}

/**
 * Keeps the end of a text, never starting it with half of a surrogate pair.
 *
 * @param text - what a stream has written so far.
 * @param limitChars - how much to keep.
 * @returns at most the last `limitChars` characters.
 */
function keepTail(text: string, limitChars: number): string {
  const tail = text.slice(-limitChars);
  return /^[\uDC00-\uDFFF]/.test(tail) ? tail.slice(1) : tail;
}

/**
 * Keeps the start of a text, never ending it with half of a surrogate pair.
 *
 * @param text - what a stream has written so far.
 * @param limitChars - how much to keep.
 * @returns at most the first `limitChars` characters.
 */
function keepHead(text: string, limitChars: number): string {
  const head = text.slice(0, limitChars);
  return text.length > limitChars && /[\uD800-\uDBFF]$/.test(head) ? head.slice(0, -1) : head;
}

/**
 * Adds a chunk to the combined output's head and tail, and records whether anything was dropped.
 *
 * @param outcome - the outcome being filled.
 * @param chunk - what the child just wrote.
 * @param limitChars - how much of the combined output is kept.
 */
function appendCombinedOutput(
  outcome: IChildProcessOutcome,
  chunk: string,
  limitChars: number,
): void {
  const combined = outcome.output + chunk;
  outcome.outputHead = keepHead(outcome.outputHead + chunk, limitChars);
  outcome.outputChars += chunk.length;
  outcome.output = keepTail(combined, limitChars);
  outcome.isOutputCut = outcome.isOutputCut || outcome.output.length < combined.length;
}
