import type { ExecFileException } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type IChildProcessOutcome,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { denoStartupAllowanceMs } from '../constants/script-sandbox.constant.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import { ScriptPhase } from '../enums/script-phase.enum.js';
import type { IScriptContext } from '../interfaces/i-script-context.js';
import type { IScriptRunOutcome } from '../interfaces/i-script-run-outcome.js';
import { DenoScriptSandbox } from './deno.script-sandbox.js';
import { IsolatedProcessRunner, toTermination } from './isolated-process-runner.spec-support.js';

/** The checkout, where `pnpm seed:deno` (task 911) puts Deno and its cache. */
const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/** The seeded Deno binary. */
const seededDeno = join(
  repositoryRoot,
  '.cache',
  'deno',
  process.platform === 'win32' ? 'deno.exe' : 'deno',
);

/** The seeded `DENO_DIR`, holding the four script libraries. */
const seededDenoDirectory = join(repositoryRoot, '.cache', 'deno-dir');

/** Long enough for a cold Deno start under a loaded machine; spike 904 measured about 0.2 s. */
const scriptTimeoutMs = 20_000;

/** A check deadline far past the script limit, so only the limit and the allowance set the process timeout. */
const deadlineMs = 600_000;

/**
 * A toolchain that answers the seeded Deno and counts how often it was asked.
 */
class CountingToolchain implements IToolchain {
  resolveCount = 0;

  resolve(kind: ToolchainKind): string {
    expect(kind).toBe(ToolchainKind.deno);
    this.resolveCount += 1;
    return seededDeno;
  }
}

/**
 * A context with a GET request, an optional response and the given variables.
 *
 * @param variables - the variables in scope.
 * @param hasResponse - whether an after script's response is present.
 * @returns the context.
 */
function createContext(variables: Record<string, string>, hasResponse = false): IScriptContext {
  return {
    request: {
      body: '',
      form: {},
      headers: { accept: ['application/json'] },
      host: '127.0.0.1',
      method: 'GET',
      params: {},
      path: '/items',
      scheme: 'http',
      sizeBytes: 0,
      url: 'http://127.0.0.1/items',
    },
    response: hasResponse
      ? {
          body: '{"id":42}',
          headers: {},
          reason: 'OK',
          responseTimeMs: 12,
          sizeBytes: 9,
          status: 200,
        }
      : null,
    variables,
  };
}

describe('DenoScriptSandbox (F48, task 957)', () => {
  const runner = new IsolatedProcessRunner();
  const toolchain = new CountingToolchain();
  const sandbox = new DenoScriptSandbox(runner, toolchain, seededDenoDirectory);
  const emptyCacheDirectory = mkdtempSync(join(tmpdir(), 'stainlex-deno-empty-'));
  let server: Server;
  let port = 0;

  /**
   * Runs one after script with the seeded sandbox.
   *
   * @param source - the script.
   * @param allowedHosts - the hosts it may reach.
   * @param variables - the variables in scope.
   * @returns its outcome.
   */
  const runAfter = (
    source: string,
    allowedHosts: string[] = [],
    variables: Record<string, string> = {},
  ): Promise<IScriptRunOutcome> =>
    sandbox.runScript({
      source,
      phase: ScriptPhase.after,
      allowedHosts,
      context: createContext(variables, true),
      timeoutMs: scriptTimeoutMs,
      deadlineMs,
    });

  beforeAll(async () => {
    if (!existsSync(seededDeno) || !existsSync(seededDenoDirectory)) {
      throw new Error(`Deno is not seeded at ${seededDeno}; run \`pnpm seed:deno\`.`);
    }
    server = createServer((_request, response) => response.end('reached'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(emptyCacheDirectory, { recursive: true, force: true });
  });

  it('resolves deno only when a script runs', async () => {
    const lazyToolchain = new CountingToolchain();
    const lazySandbox = new DenoScriptSandbox(runner, lazyToolchain, seededDenoDirectory);
    expect(lazyToolchain.resolveCount).toBe(0);
    await lazySandbox.runScript({
      source: '',
      phase: ScriptPhase.before,
      allowedHosts: [],
      context: createContext({}),
      timeoutMs: scriptTimeoutMs,
      deadlineMs,
    });
    expect(lazyToolchain.resolveCount).toBe(1);
  });

  it('cuts the process timeout, script limit plus start-up allowance, to the check deadline', async () => {
    const cutDeadlineMs = scriptTimeoutMs + 1_000;
    await sandbox.runScript({
      source: '',
      phase: ScriptPhase.before,
      allowedHosts: [],
      context: createContext({}),
      timeoutMs: scriptTimeoutMs,
      deadlineMs: cutDeadlineMs,
    });
    expect(runner.requests.at(-1)?.timeoutMs).toBe(cutDeadlineMs);
  });

  it('ends an awaiting script at its own limit inside the shim, not at the process timeout', async () => {
    const outcome = await sandbox.runScript({
      source: 'await new Promise((resolve) => setTimeout(resolve, 60_000));',
      phase: ScriptPhase.after,
      allowedHosts: [],
      context: createContext({}, true),
      timeoutMs: 500,
      deadlineMs,
    });
    expect(outcome.failure).toEqual({
      kind: MonitorFailureKind.script,
      reason: 'the script ran past 500 ms',
    });
  });

  it('runs isolated with only DENO_DIR, NO_COLOR and the update check off, and no --allow-net without hosts', async () => {
    const outcome = await runAfter('');
    expect(outcome.failure).toBeNull();
    const request = runner.requests.at(-1);
    expect(request?.isEnvironmentIsolated).toBe(true);
    expect(request?.environment).toEqual({
      DENO_DIR: seededDenoDirectory,
      NO_COLOR: '1',
      DENO_NO_UPDATE_CHECK: '1',
    });
    expect(request?.outputLimitChars).toBe(65_536);
    expect(request?.timeoutMs).toBe(scriptTimeoutMs + denoStartupAllowanceMs);
    expect(request?.args.slice(0, 6)).toEqual([
      'run',
      '--no-prompt',
      '--cached-only',
      '--no-config',
      '--frozen',
      '--v8-flags=--max-old-space-size=128',
    ]);
    expect(request?.args[6]).toMatch(/^--lock=.+deno\.lock$/u);
    expect(request?.args.some((argument) => argument.startsWith('--allow'))).toBe(false);
    expect(request?.args.at(-1)).toMatch(/sandbox[\\/]runscope-shim\.ts$/u);
  });

  it('runs scripts with DENO_NO_UPDATE_CHECK=1', async () => {
    await runAfter('');
    expect(runner.requests.at(-1)?.environment.DENO_NO_UPDATE_CHECK).toBe('1');
  });

  it('sets a variable the next step reads', async () => {
    const first = await runAfter("variables.set('itemId', JSON.parse(response.body).id);", [], {
      baseUrl: 'http://127.0.0.1',
    });
    expect(first).toEqual({
      variables: { baseUrl: 'http://127.0.0.1', itemId: '42' },
      assertions: [],
      logLines: [],
      failure: null,
    });
    const second = await sandbox.runScript({
      source: "variables.set('path', '/items/' + variables.get('itemId'));",
      phase: ScriptPhase.before,
      allowedHosts: [],
      context: createContext(first.variables),
      timeoutMs: scriptTimeoutMs,
      deadlineMs,
    });
    expect(second.variables).toEqual({ ...first.variables, path: '/items/42' });
  });

  it('records a failed chai assert as a failed assertion', async () => {
    const outcome = await runAfter(
      [
        "assert.equal(response.status, 201, 'created');",
        'assert.isTrue(response.response_time_ms < 1000);',
        "variables.set('after', 'yes');",
      ].join('\n'),
    );
    expect(outcome.failure).toBeNull();
    expect(outcome.variables).toEqual({ after: 'yes' });
    expect(outcome.assertions).toEqual([
      {
        description: 'assert.equal: created: expected 200 to equal 201',
        status: MonitorStepStatus.failed,
        expected: '201',
        actual: '200',
      },
      { description: 'assert.isTrue', status: MonitorStepStatus.passed, expected: '', actual: '' },
    ]);
  });

  it('exposes moment, _ and CryptoJS', async () => {
    const outcome = await runAfter(
      [
        "variables.set('year', moment.utc(0).format('YYYY'));",
        "variables.set('max', _.max([3, 9, 4]));",
        "variables.set('md5', CryptoJS.MD5('a').toString());",
        "variables.set('chai', typeof chai.expect);",
      ].join('\n'),
    );
    expect(outcome.failure).toBeNull();
    expect(outcome.variables).toEqual({
      year: '1970',
      max: '9',
      md5: '0cc175b9c0f1b6a831c399e269772661',
      chai: 'function',
    });
  });

  it("fills CryptoJS.PBKDF2's unset options with crypto-js 3.1.2's defaults, as Runscope's sandbox did", async () => {
    // Expected keys from crypto-js 3.1.2 itself (SHA-1, 1 iteration, 128-bit key); 4.2.0's defaults give others.
    const outcome = await runAfter(
      [
        "variables.set('none', CryptoJS.PBKDF2('password', 'salt').toString());",
        "variables.set('keySize', CryptoJS.PBKDF2('password', 'salt', { keySize: 8 }).toString());",
        "variables.set('iterations', CryptoJS.PBKDF2('password', 'salt', { iterations: 1000 }).toString());",
      ].join('\n'),
    );
    expect(outcome.failure).toBeNull();
    expect(outcome.variables).toEqual({
      none: '0c60c80f961f0e71f3a9b524af601206',
      keySize: '0c60c80f961f0e71f3a9b524af6012062fe037a6e0f0eb94fe8fc46bdc637164',
      iterations: '6e88be8bad7eae9d9e10aa061224034f',
    });
  });

  it('passes the options a script sets to CryptoJS.PBKDF2 unchanged', async () => {
    const outcome = await runAfter(
      "variables.set('key', CryptoJS.PBKDF2('password', 'salt', { keySize: 8, iterations: 2, hasher: CryptoJS.algo.SHA256 }).toString());",
    );
    expect(outcome.failure).toBeNull();
    expect(outcome.variables).toEqual({
      key: 'ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43',
    });
  });

  it('generates random bytes with CryptoJS.lib.WordArray.random', async () => {
    const outcome = await runAfter(
      "variables.set('random', CryptoJS.lib.WordArray.random(16).toString());",
    );
    expect(outcome.failure).toBeNull();
    expect(outcome.variables.random).toMatch(/^[0-9a-f]{32}$/);
  });

  it('returns log lines', async () => {
    const outcome = await runAfter("log('status', response.status); log({ id: 1 });");
    expect(outcome.logLines).toEqual(['status 200', '{"id":1}']);
  });

  it('treats console.log as a log line', async () => {
    const outcome = await runAfter("console.log('one'); console.error('two');");
    expect(outcome.failure).toBeNull();
    expect(outcome.logLines).toEqual(['one', 'two']);
  });

  it('fails offline with stainlex monitor setup named when the cache is empty', async () => {
    const offline = new DenoScriptSandbox(runner, toolchain, emptyCacheDirectory);
    const outcome = await offline.runScript({
      source: "variables.set('a', '1');",
      phase: ScriptPhase.before,
      allowedHosts: [],
      context: createContext({ kept: 'yes' }),
      timeoutMs: scriptTimeoutMs,
      deadlineMs,
    });
    expect(outcome.variables).toEqual({ kept: 'yes' });
    expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
    expect(outcome.failure?.reason).toContain('`stainlex monitor setup`');
  });

  it('reaches an allowed host on any port with the port-less --allow-net form', async () => {
    const source = `const reply = await fetch('http://127.0.0.1:${String(port)}/'); variables.set('reply', await reply.text());`;
    const allowed = await runAfter(source, ['127.0.0.1']);
    expect(runner.requests.at(-1)?.args).toContain('--allow-net=127.0.0.1');
    expect(allowed.failure).toBeNull();
    expect(allowed.variables).toEqual({ reply: 'reached' });
    const refused = await runAfter(source, ['localhost']);
    expect(refused.failure?.kind).toBe(MonitorFailureKind.script);
    expect(refused.failure?.reason).toMatch(/^NotCapable: Requires net access to "127\.0\.0\.1:/u);
  });

  it('refuses a host that would widen --allow-net before Deno starts', async () => {
    const before = runner.requests.length;
    const outcome = await runAfter('', ['127.0.0.1,example.com']);
    expect(runner.requests.length).toBe(before);
    expect(outcome.failure?.reason).toBe(
      'the sandbox cannot allow the host "127.0.0.1,example.com"',
    );
  });

  it('fails as script when V8 reaches its heap limit (exit 3)', async () => {
    const outcome = await runAfter(
      'const kept = []; for (;;) { kept.push(new Array(1e6).fill(kept.length)); }',
    );
    expect(outcome.failure).toEqual({
      kind: MonitorFailureKind.script,
      reason: 'the script ran out of memory (128 MB heap)',
    });
  });

  it('fails as script with the first stderr line when Deno ends without a result', async () => {
    const outcome = await runAfter(
      "setTimeout(() => { throw new Error('late'); }, 0); await new Promise((done) => setTimeout(done, 200));",
    );
    expect(outcome.assertions).toEqual([]);
    expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
    expect(outcome.failure?.reason).toMatch(/^Deno exited with 1: error: Uncaught .*late/u);
  });

  it('maps a signal-killed child as core does, not as a spawn failure', () => {
    const aborted: ExecFileException = Object.assign(new Error('Command failed: deno run'), {
      killed: false,
      signal: 'SIGTRAP' as const,
    });
    expect(toTermination(aborted)).toEqual({
      exitCode: null,
      signal: 'SIGTRAP',
      timedOut: false,
      spawnError: null,
    });
    const missing: ExecFileException = Object.assign(new Error('spawn deno ENOENT'), {
      code: 'ENOENT',
    });
    expect(toTermination(missing)).toEqual({
      exitCode: null,
      signal: null,
      timedOut: false,
      spawnError: 'spawn deno ENOENT',
    });
  });

  it('fails as script when V8 aborts at its heap limit with a signal', async () => {
    const signalled: IChildProcessOutcome = {
      exitCode: null,
      signal: 'SIGTRAP',
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr: '',
      output: '',
      outputHead: '',
      outputChars: 0,
      isOutputCut: false,
    };
    const fakeRunner: IProcessRunner = { run: () => Promise.resolve(signalled) };
    const outcome = await new DenoScriptSandbox(
      fakeRunner,
      toolchain,
      seededDenoDirectory,
    ).runScript({
      source: '',
      phase: ScriptPhase.after,
      allowedHosts: [],
      context: createContext({}, true),
      timeoutMs: scriptTimeoutMs,
      deadlineMs,
    });
    expect(outcome.failure).toEqual({
      kind: MonitorFailureKind.script,
      reason: 'the script ran out of memory (128 MB heap)',
    });
  });
});
