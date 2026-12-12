import type { IChildProcessRequest } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import type { IRunnerEnvironment } from '../ports/runner-environment.port.js';
import { NodeChildProcessRunner } from './node-child.process-runner.js';
import { ProcessRunnerEnvironment } from './process.runner-environment.js';

const parentEnvironment: IRunnerEnvironment = {
  read: () => ({ ...new ProcessRunnerEnvironment().read(), SECRET_FOR_PARENT: 'parent-only' }),
};

/** A request that runs a Node one-liner, never isolated unless a spec says so. */
function toNodeRequest(
  script: string,
  overrides: Partial<IChildProcessRequest> = {},
): IChildProcessRequest {
  return {
    command: process.execPath,
    args: ['-e', script],
    cwd: process.cwd(),
    environment: {},
    timeoutMs: 20_000,
    outputLimitChars: 1_000,
    isEnvironmentIsolated: false,
    ...overrides,
  };
}

describe('NodeChildProcessRunner', () => {
  const runner = new NodeChildProcessRunner(parentEnvironment);

  it('reports the exit code and the output of a child', async () => {
    const outcome = await runner.run(
      toNodeRequest('console.log("out"); console.error("err"); process.exit(3)'),
    );

    expect(outcome).toMatchObject({
      exitCode: 3,
      timedOut: false,
      spawnError: null,
      stdout: 'out\n',
      stderr: 'err\n',
      isOutputCut: false,
    });
  });

  it('writes the request text to the standard input of the child', async () => {
    const outcome = await runner.run(
      toNodeRequest('process.stdin.pipe(process.stdout)', { stdin: 'from stdin' }),
    );

    expect(outcome.stdout).toBe('from stdin');
  });

  it('keeps the end of the output and says it was cut', async () => {
    const outcome = await runner.run(
      toNodeRequest('process.stdout.write("0123456789")', { outputLimitChars: 4 }),
    );

    expect(outcome).toMatchObject({ stdout: '6789', outputChars: 10, isOutputCut: true });
    expect(outcome.outputHead).toBe('0123');
  });

  it('never splits a surrogate pair when it cuts the output', async () => {
    const outcome = await runner.run(
      toNodeRequest('process.stdout.write("ab\u{1F600}cd")', { outputLimitChars: 3 }),
    );

    expect(outcome.stdout).toBe('cd');
    expect(outcome.outputHead).toBe('ab');
  });

  it('kills a child that runs past its time limit', async () => {
    const outcome = await runner.run(
      toNodeRequest('setTimeout(() => undefined, 60000)', { timeoutMs: 200 }),
    );

    expect(outcome.timedOut).toBe(true);
  });

  it('answers a spawn error instead of rejecting', async () => {
    const outcome = await runner.run(toNodeRequest('', { command: 'stainlex-no-such-program' }));

    expect(outcome.spawnError).not.toBeNull();
    expect(outcome.exitCode).toBeNull();
  });

  it('gives an isolated child only the request variables and PATH', async () => {
    const outcome = await runner.run(
      toNodeRequest('console.log(JSON.stringify(Object.keys(process.env).sort()))', {
        environment: { DENO_DIR: '/opt/deno-dir' },
        isEnvironmentIsolated: true,
      }),
    );

    expect(outcome.stdout).not.toContain('SECRET_FOR_PARENT');
    expect(outcome.stdout).toContain('DENO_DIR');
  });

  it('gives a child that is not isolated the parent variables as well', async () => {
    const outcome = await runner.run(toNodeRequest('console.log(process.env.SECRET_FOR_PARENT)'));

    expect(outcome.stdout).toBe('parent-only\n');
  });
});
