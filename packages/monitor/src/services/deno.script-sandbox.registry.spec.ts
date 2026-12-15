import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
} from '@stainlex/writer-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { denoRegistryRecordName } from '../constants/deno-setup.constant.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { ScriptPhase } from '../enums/script-phase.enum.js';
import type { IDenoSetupTarget } from '../interfaces/i-deno-setup-target.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';
import { writeMarkers } from './deno-setup.function.js';
import { DenoScriptSandbox } from './deno.script-sandbox.js';

/** A process runner that records its request and ends as a Deno that wrote nothing. */
class RecordingProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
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

const toolchain: IToolchain = { resolve: () => '/opt/bin/deno' };

const scriptRequest: IScriptRunRequest = {
  source: '',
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
    variables: {},
  },
  timeoutMs: 1_000,
  deadlineMs: 60_000,
};

describe('DenoScriptSandbox registry (R2, the registry setup cached against)', () => {
  let denoDirectory: string;

  /** Runs one script over `denoDirectory` and returns the Deno child's request. */
  const runOnce = async (): Promise<IChildProcessRequest | undefined> => {
    const runner = new RecordingProcessRunner();
    await new DenoScriptSandbox(runner, toolchain, denoDirectory).runScript(scriptRequest);
    return runner.requests[0];
  };

  beforeEach(() => {
    denoDirectory = mkdtempSync(join(tmpdir(), 'stainlex-sandbox-registry-'));
  });

  afterEach(() => {
    rmSync(denoDirectory, { recursive: true, force: true });
  });

  it('passes the mirror setup recorded to the Deno child as NPM_CONFIG_REGISTRY', async () => {
    writeFileSync(join(denoDirectory, denoRegistryRecordName), 'http://127.0.0.1:4874/mirror/');

    const request = await runOnce();

    expect(request?.environment.NPM_CONFIG_REGISTRY).toBe('http://127.0.0.1:4874/mirror/');
    expect(request?.isEnvironmentIsolated).toBe(true);
  });

  it.each([
    ['npm registry recorded', (): void => writeRecord('https://registry.npmjs.org/')],
    ['no record (a cache from before the record)', (): void => undefined],
  ])('passes no NPM_CONFIG_REGISTRY for the %s', async (_name, prepare) => {
    prepare();

    const request = await runOnce();

    expect(request?.environment).not.toHaveProperty('NPM_CONFIG_REGISTRY');
  });

  it('records a mirror without credentials, query or fragment, and the sandbox passes that cache key', async () => {
    const binaryDirectory = join(denoDirectory, 'bin');
    mkdirSync(binaryDirectory);
    const target: IDenoSetupTarget = {
      archiveUrl: 'http://127.0.0.1:9/deno.zip',
      archiveSha256: '0'.repeat(64),
      binaryDirectory,
      denoPath: join(binaryDirectory, 'deno'),
      denoDirectory,
      npmRegistry: 'https://user:secret@mirror.example:8443/npm/?token=abc#frag',
      setupKey: 'key',
    };

    await writeMarkers(target);
    const record = readFileSync(join(denoDirectory, denoRegistryRecordName), 'utf8');
    const request = await runOnce();

    expect(record).toBe('https://mirror.example:8443/npm/');
    expect(request?.environment.NPM_CONFIG_REGISTRY).toBe('https://mirror.example:8443/npm/');
  });

  it.each(['', 'not a url', 'localhost:4873/'])(
    'fails the script, without starting Deno, when the record holds %j, naming the record',
    async (content) => {
      writeRecord(content);
      const runner = new RecordingProcessRunner();

      const outcome = await new DenoScriptSandbox(runner, toolchain, denoDirectory).runScript(
        scriptRequest,
      );

      expect(runner.requests).toEqual([]);
      expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
      expect(outcome.failure?.reason).toContain(join(denoDirectory, denoRegistryRecordName));
      expect(outcome.failure?.reason).toContain('holds no http or https registry URL');
    },
  );

  it('fails the script, without starting Deno, when the record cannot be read', async () => {
    mkdirSync(join(denoDirectory, denoRegistryRecordName));
    const runner = new RecordingProcessRunner();

    const outcome = await new DenoScriptSandbox(runner, toolchain, denoDirectory).runScript(
      scriptRequest,
    );

    expect(runner.requests).toEqual([]);
    expect(outcome.failure?.kind).toBe(MonitorFailureKind.script);
    expect(outcome.failure?.reason).toContain(denoRegistryRecordName);
  });

  /** Writes the record into `denoDirectory`. */
  function writeRecord(registry: string): void {
    writeFileSync(join(denoDirectory, denoRegistryRecordName), registry);
  }
});
