import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';

import { denoPins } from '../constants/deno-pins.constant.js';
import {
  denoCacheLockFileName,
  denoChildEnvironment,
  denoLockOutOfDateMarker,
  denoRegistryRecordName,
} from '../constants/deno-setup.constant.js';
import {
  allowedHostPattern,
  denoHeapLimitExitCodes,
  denoHeapLimitMarker,
  denoHeapLimitSignals,
  denoPackageLoadFailurePattern,
  denoSetupCommand,
  denoStartupAllowanceMs,
  outOfLockImportReason,
  scriptHeapLimitMb,
  scriptLockDirectoryPrefix,
  scriptOutputLimitChars,
} from '../constants/script-sandbox.constant.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { DenoRegistryRecordInvalidException } from '../exceptions/deno-registry-record-invalid.exception.js';
import type { IScriptRunOutcome } from '../interfaces/i-script-run-outcome.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';
import type { IScriptShimResult } from '../interfaces/i-script-shim-result.js';
import type { IScriptSandbox } from '../ports/script-sandbox.port.js';
import { validateScriptShimResult } from '../schemas/script-shim-result.schema.js';
import { readRecordedMirror } from './deno-setup.function.js';

/**
 * The Runscope shim Deno runs: `packages/monitor/sandbox/runscope-shim.ts`, from `src/services/` or `dist/services/`.
 * `monitor bundle` copies it into the Lambda layer.
 */
export const runscopeShimPath = fileURLToPath(
  new URL('../../sandbox/runscope-shim.ts', import.meta.url),
);

/**
 * The flags of every script run (design §10, spike 904, R-18): never prompt, load modules only from the seeded cache,
 * read no `deno.json`, refuse any package the lock lacks (`--frozen`, beside the `--lock` each run adds), and cap the
 * V8 heap. No `--allow-*` flag but `--allow-net`, so the script may not read, write, run, read the environment, load
 * FFI or query the system.
 */
const denoRunFlags: readonly string[] = [
  'run',
  '--no-prompt',
  '--cached-only',
  '--no-config',
  '--frozen',
  `--v8-flags=--max-old-space-size=${String(scriptHeapLimitMb)}`,
];

/**
 * Runs each before or after script in its own Deno process, behind the Runscope shim (F48, design §10, D136).
 *
 * @remarks
 * The child is started through writer-kit's `IProcessRunner`, which production binds to core's one
 * `ChildProcessService`, so `stop` and `kill` reach it. It is environment-isolated and gets only `DENO_DIR`,
 * `NO_COLOR` and `DENO_NO_UPDATE_CHECK=1` on top of the few variables every child keeps, so no secret reaches the
 * script but the variables the check hands it. Deno files npm packages under the registry's host, so when the
 * `DENO_DIR` records a mirror ({@link denoRegistryRecordName}, written by setup) the child also gets
 * `NPM_CONFIG_REGISTRY` naming it; `--cached-only` still keeps it off the network (P8). The record, never the user's
 * environment, decides, so a cache stays usable after the mirror is unset. Each run reads the libraries against
 * `denoPins.lock`, the lock setup cached them with, written to a temporary directory for that run and removed after
 * it: a frozen `deno cache` writes npm metadata only for the four libraries, so a lockless run cannot resolve their
 * transitive packages offline (task 1132). So a run needs a writable `os.tmpdir()`. Deno is resolved through
 * `IToolchain` when a script runs, never when the sandbox is built, so a run with no script needs no Deno. Every
 * failure is an outcome of kind `script`, a lock that cannot be written or a record that cannot be used included;
 * only a missing Deno throws (`IToolchain.resolve`'s `ToolchainNotFoundException`, whose hint names `stainlex monitor
 * setup`).
 */
export class DenoScriptSandbox implements IScriptSandbox {
  private readonly denoDirectory: string;

  /**
   * @param processRunner - starts the Deno process.
   * @param toolchain - finds the Deno executable, when the first script runs.
   * @param denoDirectory - the cache holding the script libraries, as core's `EnvService.resolveDenoDirectory` reads
   *   it from `STAINLEX_DENO_DIR`; a relative path is resolved against the working directory.
   * @param shimPath - the Runscope shim Deno runs; {@link runscopeShimPath} unless the Lambda runner passes the one
   *   in its layer.
   */
  constructor(
    private readonly processRunner: IProcessRunner,
    private readonly toolchain: IToolchain,
    denoDirectory: string,
    private readonly shimPath: string = runscopeShimPath,
  ) {
    this.denoDirectory = resolve(denoDirectory);
  }

  /**
   * Runs one script in the sandbox.
   *
   * @param request - the source, its phase, the hosts it may reach, its context and its time limit.
   * @returns the variables after the script, its assertions and log lines (not yet redacted: the caller holds the
   *   redaction set), or the failure that stopped it, with the variables it was given.
   */
  async runScript(request: IScriptRunRequest): Promise<IScriptRunOutcome> {
    const refusedHost = request.allowedHosts.find((host) => !allowedHostPattern.test(host));
    if (refusedHost !== undefined) {
      return toFailedOutcome(
        request,
        `the sandbox cannot allow the host ${JSON.stringify(refusedHost)}`,
      );
    }
    let lockDirectory: string;
    try {
      lockDirectory = await mkdtemp(join(tmpdir(), scriptLockDirectoryPrefix));
    } catch (error) {
      return toFailedOutcome(request, toLockWriteFailure(error));
    }
    try {
      return await this.runWithLock(request, join(lockDirectory, denoCacheLockFileName));
    } finally {
      // Best effort: a directory left behind holds one small lock, and must never fail a script that ran.
      await rm(lockDirectory, { recursive: true, force: true, maxRetries: 3 }).catch(
        () => undefined,
      );
    }
  }

  /**
   * Writes the pinned lock, reads the mirror the `DENO_DIR` records, then runs the script against both.
   *
   * @param request - the script.
   * @param lockPath - where this run's copy of the pinned lock goes, in its own temporary directory.
   * @returns the script's outcome, or a `script` failure naming the error code when the lock cannot be written or the
   *   registry record exists but cannot be read; Deno is not started then.
   */
  private async runWithLock(
    request: IScriptRunRequest,
    lockPath: string,
  ): Promise<IScriptRunOutcome> {
    try {
      await writeFile(lockPath, JSON.stringify(denoPins.lock));
    } catch (error) {
      return toFailedOutcome(request, toLockWriteFailure(error));
    }
    let mirror: string | null;
    try {
      mirror = await readRecordedMirror(this.denoDirectory);
    } catch (error) {
      return toFailedOutcome(request, this.toRecordReadFailure(error));
    }
    const processRequest = this.toProcessRequest(request, lockPath, mirror);
    const processOutcome = await this.processRunner.run(processRequest);
    return toScriptOutcome(request, processOutcome);
  }

  /**
   * Names why the `DENO_DIR`'s registry record could not be used.
   *
   * @param error - what {@link readRecordedMirror} threw.
   * @returns the message of a {@link DenoRegistryRecordInvalidException}, or the read failure naming the record and the
   *   error code.
   */
  private toRecordReadFailure(error: unknown): string {
    if (error instanceof DenoRegistryRecordInvalidException) {
      return error.message;
    }
    const record = join(this.denoDirectory, denoRegistryRecordName);
    return `the sandbox could not read ${record} (${readErrorCode(error)})`;
  }

  /**
   * Builds the Deno command line for one script.
   *
   * @param request - the script.
   * @param lockPath - this run's copy of the pinned lock, in its own temporary directory.
   * @param mirror - the registry the `DENO_DIR` was cached against, passed as `NPM_CONFIG_REGISTRY`; `null` for npm's
   *   own, which Deno uses unset.
   * @returns the child process: `deno run <flags> --lock=<lockPath> [--allow-net=<hosts>] <shim>`, the script, its
   *   context and its time limit on stdin. Its own timeout is the script's limit plus {@link denoStartupAllowanceMs},
   *   cut to the check's deadline.
   */
  private toProcessRequest(
    request: IScriptRunRequest,
    lockPath: string,
    mirror: string | null,
  ): IChildProcessRequest {
    const hosts = [...new Set(request.allowedHosts)].sort();
    // No hosts, no flag: an empty `--allow-net` would allow every host.
    const netFlags = hosts.length === 0 ? [] : [`--allow-net=${hosts.join(',')}`];
    const environment: Record<string, string> = {
      DENO_DIR: this.denoDirectory,
      NO_COLOR: '1',
      ...denoChildEnvironment,
    };
    if (mirror !== null) {
      environment.NPM_CONFIG_REGISTRY = mirror;
    }
    return {
      command: this.toolchain.resolve(ToolchainKind.deno),
      args: [...denoRunFlags, `--lock=${lockPath}`, ...netFlags, this.shimPath],
      cwd: dirname(this.shimPath),
      environment,
      timeoutMs: Math.min(request.timeoutMs + denoStartupAllowanceMs, request.deadlineMs),
      outputLimitChars: scriptOutputLimitChars,
      isEnvironmentIsolated: true,
      stdin: JSON.stringify({
        source: request.source,
        context: request.context,
        timeoutMs: request.timeoutMs,
      }),
    };
  }
}

/**
 * Reads how the script ended from how its Deno process ended.
 *
 * @param request - the script.
 * @param processOutcome - the process's exit and output.
 * @returns the shim's result, or a `script` failure when the process did not end with one.
 */
function toScriptOutcome(
  request: IScriptRunRequest,
  processOutcome: IChildProcessOutcome,
): IScriptRunOutcome {
  const processFailure = resolveProcessFailure(request, processOutcome);
  if (processFailure !== null) {
    return toFailedOutcome(request, processFailure);
  }
  const shimResult = parseShimResult(processOutcome.stdout);
  if (shimResult === null) {
    return toFailedOutcome(
      request,
      `the script stopped without a result: ${readFirstLine(processOutcome.stderr)}`,
    );
  }
  const { variables, assertions, logLines, error } = shimResult;
  if (error === null) {
    return { variables, assertions, logLines, failure: null };
  }
  const isOutOfLockImport =
    denoPackageLoadFailurePattern.test(error) || error.includes(denoLockOutOfDateMarker);
  const reason = isOutOfLockImport ? outOfLockImportReason : error;
  return { variables, assertions, logLines, failure: { kind: MonitorFailureKind.script, reason } };
}

/**
 * Names why the run's copy of the pinned lock could not be written.
 *
 * @param error - what `mkdtemp` or `writeFile` rejected with.
 * @returns the reason, naming the temporary directory and the error code but never the run's random path, so the
 *   same fault reads the same on every run (P3).
 */
function toLockWriteFailure(error: unknown): string {
  return `the sandbox could not write the pinned lock into ${tmpdir()} (${readErrorCode(error)})`;
}

/**
 * Reads the error code of a file-system failure.
 *
 * @param error - what a `node:fs` call rejected with.
 * @returns its `code`, such as `EACCES`, or `an unknown error` when it has none.
 */
function readErrorCode(error: unknown): string {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'an unknown error';
}

/**
 * Names why the process ended without a result, if it did.
 *
 * @param request - the script, for its time limit.
 * @param processOutcome - the process's exit and output.
 * @returns the failure's reason, or `null` when the process exited with `0` and its output fits the limit.
 */
function resolveProcessFailure(
  request: IScriptRunRequest,
  processOutcome: IChildProcessOutcome,
): string | null {
  const { spawnError, timedOut, exitCode, stderr, isOutputCut } = processOutcome;
  if (spawnError !== null) {
    return `Deno did not start: ${spawnError}`;
  }
  if (timedOut) {
    return `the script ran past ${String(request.timeoutMs)} ms`;
  }
  if (isHeapLimitExit(processOutcome)) {
    return `the script ran out of memory (${String(scriptHeapLimitMb)} MB heap)`;
  }
  if (stderr.includes('--cached-only')) {
    return `Deno's cache lacks the script libraries; run \`${denoSetupCommand}\``;
  }
  if (isOutputCut) {
    return `the script's output passed ${String(scriptOutputLimitChars)} characters`;
  }
  return exitCode === 0
    ? null
    : `Deno exited with ${String(exitCode ?? processOutcome.signal)}: ${readFirstLine(stderr)}`;
}

/**
 * Tells whether V8 stopped the process at its heap limit.
 *
 * @param processOutcome - the process's exit and output.
 * @returns `true` for one of {@link denoHeapLimitExitCodes} or {@link denoHeapLimitSignals}, or V8's out-of-memory
 *   line on stderr.
 */
function isHeapLimitExit(processOutcome: IChildProcessOutcome): boolean {
  const { exitCode, signal, stderr } = processOutcome;
  return (
    (exitCode !== null && denoHeapLimitExitCodes.includes(exitCode)) ||
    (signal !== null && denoHeapLimitSignals.includes(signal)) ||
    stderr.includes(denoHeapLimitMarker)
  );
}

/**
 * Parses and narrows the shim's stdout.
 *
 * @param stdout - everything the process wrote to stdout.
 * @returns the result, or `null` when it is not JSON or not the shim's shape.
 */
function parseShimResult(stdout: string): IScriptShimResult | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return null;
  }
  return validateScriptShimResult(parsed) ? parsed : null;
}

/**
 * Builds the outcome of a script that did not finish.
 *
 * @param request - the script, whose variables are kept as they were.
 * @param reason - why it failed, one line.
 * @returns no assertions, no log lines and a `script` failure.
 */
function toFailedOutcome(request: IScriptRunRequest, reason: string): IScriptRunOutcome {
  return {
    variables: { ...request.context.variables },
    assertions: [],
    logLines: [],
    failure: { kind: MonitorFailureKind.script, reason },
  };
}

/**
 * Reads the first non-blank line of a stream.
 *
 * @param text - what the process wrote.
 * @returns the line, trimmed, or `no output`.
 */
function readFirstLine(text: string): string {
  return (
    text
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line !== '') ?? 'no output'
  );
}
