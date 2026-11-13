import type * as childProcess from 'node:child_process';

import { describe, expect, it, vi } from 'vitest';

import { ChildProcessService } from './child-process.service.js';
import { EnvService } from './env.service.js';

/**
 * What Node throws from `spawn` itself when Windows refuses `CreateProcess` (`ACCESS_DENIED`, mapped to
 * `EPERM`): every spawn failure but `EACCES`, `EAGAIN`, `EMFILE`, `ENFILE` and `ENOENT` is thrown, not
 * emitted as an `error` event.
 */
const refusal = Object.assign(new Error('spawn EPERM'), {
  code: 'EPERM',
  errno: -4048,
  syscall: 'spawn',
});

vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof childProcess>()),
  spawn: (): never => {
    throw refusal;
  },
}));

describe('ChildProcessService when Node throws from spawn (M4 task 327)', () => {
  it('run resolves with the spawn error, never rejects', async () => {
    const service = new ChildProcessService(new EnvService(), 1_000);

    const outcome = await service.run({
      command: process.execPath,
      args: ['-e', ''],
      cwd: process.cwd(),
      environment: {},
      timeoutMs: 10_000,
      outputLimitChars: 1_000,
      isEnvironmentIsolated: false,
    });

    expect(outcome).toMatchObject({ exitCode: null, spawnError: 'spawn EPERM', timedOut: false });
  });

  it('launch returns a process already exited that hands each listener the reason, never throws', async () => {
    const service = new ChildProcessService(new EnvService(), 1_000);
    const chunks: string[] = [];

    const launched = service.launch({
      command: process.execPath,
      args: ['-e', ''],
      cwd: process.cwd(),
      environment: {},
    });
    launched.onOutput((chunk) => chunks.push(chunk));
    await launched.exited;
    await launched.stop();

    expect(launched.hasExited()).toBe(true);
    expect(chunks).toEqual(['spawn EPERM']);
  });
});
