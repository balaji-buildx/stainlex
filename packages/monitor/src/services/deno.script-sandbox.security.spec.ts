import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type IToolchain, ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { ScriptPhase } from '../enums/script-phase.enum.js';
import type { IScriptContext } from '../interfaces/i-script-context.js';
import type { IScriptRunOutcome } from '../interfaces/i-script-run-outcome.js';
import { DenoScriptSandbox } from './deno.script-sandbox.js';
import { IsolatedProcessRunner } from './isolated-process-runner.spec-support.js';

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

/** Long enough for a cold Deno start under a loaded machine. */
const scriptTimeoutMs = 20_000;

/** The short limit the endless loop is killed at. */
const loopTimeoutMs = 3000;

/** A test's own limit: the loop and the heap tests start Deno and wait for it to be stopped. */
const testTimeoutMs = 60_000;

/** A secret in the parent process that no request hands to a script. */
const parentSecret = 'sentinel-parent-secret-9f3a1c';

/** The name of the parent variable holding {@link parentSecret}. */
const parentSecretName = 'STAINLEX_SECURITY_SPEC_SECRET';

/** A toolchain that answers the seeded Deno. */
const seededToolchain: IToolchain = {
  resolve(kind: ToolchainKind): string {
    expect(kind).toBe(ToolchainKind.deno);
    return seededDeno;
  },
};

/** The context of every script: a GET request, a response and the given variables. */
const createContext = (variables: Record<string, string>): IScriptContext => ({
  request: {
    body: '',
    form: {},
    headers: {},
    host: '127.0.0.1',
    method: 'GET',
    params: {},
    path: '/items',
    scheme: 'http',
    sizeBytes: 0,
    url: 'http://127.0.0.1/items',
  },
  response: { body: '{}', headers: {}, reason: 'OK', responseTimeMs: 1, sizeBytes: 2, status: 200 },
  variables,
});

/**
 * Starts a local HTTP server that counts the requests it gets.
 *
 * @param hits - receives one entry per request.
 * @returns the listening server and its port.
 */
async function listen(hits: string[]): Promise<{ server: Server; port: number }> {
  const server = createServer((request, response) => {
    hits.push(request.url ?? '');
    response.end('reached');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: (server.address() as AddressInfo).port };
}

describe('DenoScriptSandbox security (F48, task 958)', () => {
  const runner = new IsolatedProcessRunner();
  const sandbox = new DenoScriptSandbox(runner, seededToolchain, seededDenoDirectory);
  const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-deno-security-'));
  const ownHits: string[] = [];
  const foreignHits: string[] = [];
  let ownServer: Server;
  let foreignServer: Server;
  let ownPort = 0;
  let foreignPort = 0;

  /**
   * Runs one after script with the seeded sandbox.
   *
   * @param source - the script.
   * @param allowedHosts - the hosts it may reach.
   * @param timeoutMs - its time limit.
   * @returns its outcome.
   */
  const runAfter = (
    source: string,
    allowedHosts: string[] = [],
    timeoutMs = scriptTimeoutMs,
  ): Promise<IScriptRunOutcome> =>
    sandbox.runScript({
      source,
      phase: ScriptPhase.after,
      allowedHosts,
      context: createContext({}),
      timeoutMs,
      deadlineMs: testTimeoutMs,
    });

  beforeAll(async () => {
    if (!existsSync(seededDeno) || !existsSync(seededDenoDirectory)) {
      throw new Error(`Deno is not seeded at ${seededDeno}; run \`pnpm seed:deno\`.`);
    }
    vi.stubEnv(parentSecretName, parentSecret);
    ({ server: ownServer, port: ownPort } = await listen(ownHits));
    ({ server: foreignServer, port: foreignPort } = await listen(foreignHits));
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await Promise.all(
      [ownServer, foreignServer].map(
        (server) => new Promise<void>((resolve) => server.close(() => resolve())),
      ),
    );
    rmSync(scratchDirectory, { recursive: true, force: true });
  });

  it('refuses a write', async () => {
    const target = join(scratchDirectory, 'written.txt');
    const outcome = await runAfter(
      `await Deno.writeTextFile(${JSON.stringify(target)}, 'escaped');`,
    );
    expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
    expect(outcome.failure?.reason).toMatch(/^NotCapable: Requires write access to /u);
    expect(existsSync(target)).toBe(false);
  });

  it('refuses a subprocess', async () => {
    const outcome = await runAfter(
      `await new Deno.Command(${JSON.stringify(seededDeno)}, { args: ['--version'] }).output();`,
    );
    expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
    expect(outcome.failure?.reason).toMatch(/^NotCapable: Requires run access to /u);
  });

  it('refuses an environment read', async () => {
    const outcome = await runAfter(
      `variables.set('seen', String(Deno.env.get(${JSON.stringify(parentSecretName)})));`,
    );
    expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
    expect(outcome.failure?.reason).toMatch(/^NotCapable: Requires env access to /u);
    expect(JSON.stringify(outcome)).not.toContain(parentSecret);
  });

  it('refuses a host outside the check', async () => {
    const outcome = await runAfter(`await fetch('http://localhost:${String(foreignPort)}/');`, [
      '127.0.0.1',
    ]);
    expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
    expect(outcome.failure?.reason).toMatch(/^NotCapable: Requires net access to "localhost:/u);
    expect(foreignHits).toEqual([]);
  });

  it("allows the check's own host", async () => {
    const outcome = await runAfter(
      `const reply = await fetch('http://127.0.0.1:${String(ownPort)}/own'); variables.set('reply', await reply.text());`,
      ['127.0.0.1'],
    );
    expect(runner.requests.at(-1)?.args).toContain('--allow-net=127.0.0.1');
    expect(outcome.failure).toBeNull();
    expect(outcome.variables).toEqual({ reply: 'reached' });
    expect(ownHits).toEqual(['/own']);
  });

  it(
    'kills an endless loop at the timeout',
    async () => {
      const outcome = await runAfter('for (;;) {}', [], loopTimeoutMs);
      expect(outcome.failure).toEqual({
        kind: MonitorFailureKind.script,
        reason: `the script ran past ${String(loopTimeoutMs)} ms`,
      });
    },
    testTimeoutMs,
  );

  it(
    'stops a script past the memory limit',
    async () => {
      const outcome = await runAfter(
        'const kept = []; for (;;) { kept.push(new Array(1e6).fill(kept.length)); }',
      );
      expect(outcome.failure).toEqual({
        kind: MonitorFailureKind.script,
        reason: 'the script ran out of memory (128 MB heap)',
      });
    },
    testTimeoutMs,
  );

  it('sees no secret it was not given', async () => {
    const outcome = await runAfter(
      [
        'try {',
        `  log('env', Deno.env.get(${JSON.stringify(parentSecretName)}));`,
        '} catch (error) {',
        "  log('refused', error instanceof Error ? error.name : 'unknown');",
        '}',
        "log('keys', typeof Deno.env.toObject);",
      ].join('\n'),
    );
    expect(runner.requests.at(-1)?.isEnvironmentIsolated).toBe(true);
    expect(JSON.stringify(runner.requests.at(-1))).not.toContain(parentSecret);
    expect(JSON.stringify(outcome)).not.toContain(parentSecret);
    expect(outcome.logLines[0]).toBe('refused NotCapable');
  });
});
