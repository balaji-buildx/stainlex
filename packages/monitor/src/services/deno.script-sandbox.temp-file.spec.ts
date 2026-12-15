import { existsSync } from 'node:fs';
import type * as nodeFsPromises from 'node:fs/promises';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
} from '@stainlex/writer-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { outOfLockImportReason } from '../constants/script-sandbox.constant.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { ScriptPhase } from '../enums/script-phase.enum.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';
import { DenoScriptSandbox } from './deno.script-sandbox.js';

/** The three calls the sandbox makes for its lock, each passing through to Node until a test makes it fail. */
vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof nodeFsPromises>();
  return {
    ...original,
    mkdtemp: vi.fn(original.mkdtemp),
    writeFile: vi.fn(original.writeFile),
    rm: vi.fn(original.rm),
  };
});

afterEach(() => {
  vi.clearAllMocks();
});

/** A process runner that records each request and ends as a shim that set one variable, with the given error. */
class PassingProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  /** @param shimError - the error the shim reports, `null` for a script that finished. */
  constructor(private readonly shimError: string | null = null) {}

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    const stdout = JSON.stringify({
      variables: { ran: 'yes' },
      assertions: [],
      logLines: [],
      error: this.shimError,
    });
    return Promise.resolve({
      exitCode: 0,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout,
      stderr: '',
      output: stdout,
      outputHead: stdout,
      outputChars: stdout.length,
      isOutputCut: false,
    });
  }
}

const toolchain: IToolchain = { resolve: () => '/opt/bin/deno' };

const scriptRequest: IScriptRunRequest = {
  source: "variables.set('ran', 'yes');",
  phase: ScriptPhase.before,
  allowedHosts: [],
  context: {
    request: {
      body: '',
      form: {},
      headers: {},
      host: 'example.test',
      method: 'GET',
      params: {},
      path: '/',
      scheme: 'https',
      sizeBytes: 0,
      url: 'https://example.test/',
    },
    response: null,
    variables: { kept: 'yes' },
  },
  timeoutMs: 1_000,
  deadlineMs: 60_000,
};

/**
 * Builds the error Node rejects a file-system call with.
 *
 * @param code - the errno code.
 * @returns the error, carrying the code as Node's do.
 */
function toFileSystemFault(code: string): Error {
  return Object.assign(new Error(`${code}: refused, open '/random/path'`), { code });
}

/**
 * Reads the temporary directory the sandbox created for its lock, from the `mkdtemp` mock.
 *
 * @returns the directory, once `mkdtemp` has resolved.
 */
async function readLockDirectory(): Promise<string> {
  const created = vi.mocked(mkdtemp).mock.results[0];
  if (created?.type !== 'return') {
    throw new Error('the sandbox created no lock directory');
  }
  // `mkdtemp`'s buffer overload widens the mock's type; the sandbox calls the string one.
  return String(await created.value);
}

describe('DenoScriptSandbox temporary lock file (R2, task 1132 review)', () => {
  it('fails the step, never the run, when the temporary directory cannot be created', async () => {
    vi.mocked(mkdtemp).mockRejectedValueOnce(toFileSystemFault('EACCES'));
    const runner = new PassingProcessRunner();

    const outcome = await new DenoScriptSandbox(runner, toolchain, '/opt/deno-dir').runScript(
      scriptRequest,
    );

    expect(runner.requests).toEqual([]);
    expect(outcome).toEqual({
      variables: { kept: 'yes' },
      assertions: [],
      logLines: [],
      failure: {
        kind: MonitorFailureKind.script,
        reason: `the sandbox could not write the pinned lock into ${tmpdir()} (EACCES)`,
      },
    });
  });

  it('fails the step when the lock cannot be written, and removes its directory', async () => {
    vi.mocked(writeFile).mockRejectedValueOnce(toFileSystemFault('ENOSPC'));
    const runner = new PassingProcessRunner();

    const outcome = await new DenoScriptSandbox(runner, toolchain, '/opt/deno-dir').runScript(
      scriptRequest,
    );

    expect(runner.requests).toEqual([]);
    expect(outcome.failure).toEqual({
      kind: MonitorFailureKind.script,
      reason: `the sandbox could not write the pinned lock into ${tmpdir()} (ENOSPC)`,
    });
    expect(existsSync(await readLockDirectory())).toBe(false);
  });

  it('keeps the outcome of a script that ran when the lock cannot be removed', async () => {
    vi.mocked(rm).mockRejectedValueOnce(toFileSystemFault('EBUSY'));
    const runner = new PassingProcessRunner();

    const outcome = await new DenoScriptSandbox(runner, toolchain, '/opt/deno-dir').runScript(
      scriptRequest,
    );

    expect(outcome).toEqual({
      variables: { ran: 'yes' },
      assertions: [],
      logLines: [],
      failure: null,
    });
    // The refusal was used once; this call reaches Node and tidies the directory the run left.
    await rm(await readLockDirectory(), { recursive: true, force: true });
  });

  it('leaves no lock directory behind when Deno is missing', async () => {
    // Core's `ToolchainNotFoundException` stands behind this throw in production; monitor cannot import core.
    const missingToolchain: IToolchain = {
      resolve: () => {
        throw new Error('Deno is not installed; run `stainlex monitor setup`');
      },
    };

    await expect(
      new DenoScriptSandbox(
        new PassingProcessRunner(),
        missingToolchain,
        '/opt/deno-dir',
      ).runScript(scriptRequest),
    ).rejects.toThrow('Deno is not installed');
    expect(existsSync(await readLockDirectory())).toBe(false);
  });

  it.each([
    [
      'the npm package-load failure of Deno',
      'TypeError: Failed loading https://registry.npmjs.org/left-pad for package "left-pad"',
      outOfLockImportReason,
    ],
    [
      'an error of the script that mentions Failed loading',
      'Error: Failed loading the user profile',
      'Error: Failed loading the user profile',
    ],
    [
      'the lockfile refusal of Deno',
      'TypeError: The lockfile is out of date. Run `deno install --frozen=false`',
      outOfLockImportReason,
    ],
  ])('reads %s as its reason', async (_errorName, shimError, reason) => {
    const outcome = await new DenoScriptSandbox(
      new PassingProcessRunner(shimError),
      toolchain,
      '/opt/deno-dir',
    ).runScript(scriptRequest);

    expect(outcome.failure).toEqual({ kind: MonitorFailureKind.script, reason });
  });
});
