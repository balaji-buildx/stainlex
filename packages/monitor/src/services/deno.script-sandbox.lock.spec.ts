import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
} from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { denoPins } from '../constants/deno-pins.constant.js';
import { outOfLockImportReason } from '../constants/script-sandbox.constant.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import { ScriptPhase } from '../enums/script-phase.enum.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';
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

/**
 * The checkout's seeded `DENO_DIR`: a fresh seed holds registry metadata only for the four libraries, an older one for
 * every package.
 */
const seededDenoDirectory = join(repositoryRoot, '.cache', 'deno-dir');

/** The seeded `DENO_DIR`'s npm cache, holding the 11-package closure. */
const seededNpmCache = join(seededDenoDirectory, 'npm');

/** The registry folder Deno files npm packages under, inside `DENO_DIR/npm`. */
const registryFolder = 'registry.npmjs.org';

/**
 * A process runner that records each request and the lock file `--lock` named while the process ran, then ends as
 * a Deno that wrote nothing.
 */
class LockReadingProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];
  readonly lockContents: string[] = [];

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    const lockPath = request.args
      .find((argument) => argument.startsWith('--lock='))
      ?.slice('--lock='.length);
    this.lockContents.push(lockPath === undefined ? '' : readFileSync(lockPath, 'utf8'));
    return Promise.resolve({
      exitCode: 0,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr: '',
      output: '',
      outputHead: '',
      outputChars: 0,
      isOutputCut: false,
    });
  }
}

/**
 * Builds a script request with an empty GET context.
 *
 * @param source - the script.
 * @returns the request, with room for a cold Deno start.
 */
function createScriptRequest(source: string): IScriptRunRequest {
  return {
    source,
    phase: ScriptPhase.before,
    allowedHosts: [],
    context: {
      request: {
        body: '',
        form: {},
        headers: {},
        host: '127.0.0.1',
        method: 'GET',
        params: {},
        path: '/',
        scheme: 'http',
        sizeBytes: 0,
        url: 'http://127.0.0.1/',
      },
      response: null,
      variables: {},
    },
    timeoutMs: 20_000,
    deadlineMs: 600_000,
  };
}

describe('DenoScriptSandbox pinned lock (R2, R-18)', () => {
  it('runs each script frozen against the pinned lock setup cached with, and removes the lock after', async () => {
    const runner = new LockReadingProcessRunner();
    const toolchain: IToolchain = { resolve: () => '/opt/bin/deno' };

    await new DenoScriptSandbox(runner, toolchain, '/opt/deno-dir').runScript(
      createScriptRequest(''),
    );

    const args = runner.requests[0]?.args ?? [];
    const lockArgument = args.find((argument) => argument.startsWith('--lock='));
    expect(args).toContain('--cached-only');
    expect(args).toContain('--frozen');
    expect(args).not.toContain('--no-lock');
    expect(lockArgument).toBeDefined();
    expect(JSON.parse(runner.lockContents[0] ?? '')).toEqual(denoPins.lock);
    expect(existsSync(lockArgument?.slice('--lock='.length) ?? '')).toBe(false);
    expect(runner.requests[0]?.environment.DENO_NO_UPDATE_CHECK).toBe('1');
  });

  describe('offline, over the cache a frozen setup writes', () => {
    const denoDirectory = mkdtempSync(join(tmpdir(), 'stainlex-deno-frozen-'));

    beforeAll(() => {
      if (!existsSync(seededDeno) || !existsSync(seededNpmCache)) {
        throw new Error(`Deno is not seeded at ${seededDeno}; run \`pnpm seed:deno\`.`);
      }
      cpSync(seededNpmCache, join(denoDirectory, 'npm'), { recursive: true });
      // A frozen `deno cache` writes `registry.json` only for the libraries the module imports (task 1132), so the
      // transitive packages keep their tarballs but lose their metadata. A fresh seed is already in that shape and an
      // older one still holds the metadata, so a missing file is fine; a missing package is not.
      const libraryNames = new Set(denoPins.libraries.map(({ specifier }) => specifier));
      Object.keys(denoPins.lock.npm)
        .filter((key) => !libraryNames.has(`npm:${key}`))
        .map((key) => key.slice(0, key.lastIndexOf('@')))
        .forEach((name) => {
          const packageDirectory = join(denoDirectory, 'npm', registryFolder, name);
          if (!existsSync(packageDirectory)) {
            throw new Error(`The seeded cache lacks ${name}; run \`pnpm seed:deno\`.`);
          }
          rmSync(join(packageDirectory, 'registry.json'), { force: true });
        });
    });

    afterAll(() => {
      rmSync(denoDirectory, { recursive: true, force: true });
    });

    it('runs a chai assertion, whose transitive packages have no registry metadata', async () => {
      const toolchain: IToolchain = { resolve: () => seededDeno };
      const sandbox = new DenoScriptSandbox(new IsolatedProcessRunner(), toolchain, denoDirectory);

      const outcome = await sandbox.runScript(
        createScriptRequest("assert.deepEqual({ a: 1 }, { a: 1 }); variables.set('ran', 'yes');"),
      );

      expect(outcome).toEqual({
        variables: { ran: 'yes' },
        assertions: [
          {
            description: 'assert.deepEqual',
            status: MonitorStepStatus.passed,
            expected: '',
            actual: '',
          },
        ],
        logLines: [],
        failure: null,
      });
    });

    it.each([
      ['the cache a frozen setup writes', (): string => denoDirectory],
      [
        'the checkout seeded cache as it is (a fresh seed lacks transitive metadata, an older one holds it)',
        (): string => seededDenoDirectory,
      ],
    ])(
      'names the pinned libraries when a script imports a package outside the lock, over %s',
      async (_cacheName, resolveDenoDirectory) => {
        const toolchain: IToolchain = { resolve: () => seededDeno };
        const sandbox = new DenoScriptSandbox(
          new IsolatedProcessRunner(),
          toolchain,
          resolveDenoDirectory(),
        );

        const outcome = await sandbox.runScript(
          createScriptRequest("await import('npm:moment@2.29.3');"),
        );

        expect(outcome.failure).toEqual({
          kind: MonitorFailureKind.script,
          reason: outOfLockImportReason,
        });
      },
    );
  });
});
