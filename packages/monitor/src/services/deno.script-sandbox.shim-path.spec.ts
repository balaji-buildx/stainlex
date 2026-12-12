import { dirname, resolve } from 'node:path';

import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
} from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { ScriptPhase } from '../enums/script-phase.enum.js';
import type { IScriptRunRequest } from '../interfaces/i-script-run-request.js';
import { DenoScriptSandbox, runscopeShimPath } from './deno.script-sandbox.js';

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

describe('DenoScriptSandbox shim path (F48, M16 task 1021)', () => {
  it('runs the shim from the given path', async () => {
    const runner = new RecordingProcessRunner();
    const layerShim = resolve('/opt/sandbox/runscope-shim.ts');

    await new DenoScriptSandbox(runner, toolchain, '/opt/deno-dir', layerShim).runScript(
      scriptRequest,
    );

    expect(runner.requests[0]?.args.at(-1)).toBe(layerShim);
    expect(runner.requests[0]?.cwd).toBe(dirname(layerShim));
  });

  it('runs the module-relative shim when no path is given', async () => {
    const runner = new RecordingProcessRunner();

    await new DenoScriptSandbox(runner, toolchain, '/opt/deno-dir').runScript(scriptRequest);

    expect(runner.requests[0]?.args.at(-1)).toBe(runscopeShimPath);
  });
});
