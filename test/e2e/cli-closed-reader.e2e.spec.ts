import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { repositoryRoot } from './e2e-support.js';

const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');

/** What the CLI did when its stdout reader closed early: its exit code and everything it wrote on stderr. */
interface IClosedReaderRun {
  exitCode: number | null;
  stderr: string;
}

/**
 * Runs the built CLI with stdout piped into a reader that closes early, as `stainlex ... | head -1` does.
 *
 * @param args - the CLI's arguments.
 * @param isClosingAtOnce - `true` to close the reader before the CLI writes anything; `false` to close it after the
 *   first chunk, mid-document.
 * @returns the exit code and stderr.
 */
async function runIntoClosedReader(
  args: readonly string[],
  isClosingAtOnce: boolean,
): Promise<IClosedReaderRun> {
  if (!existsSync(cliPath)) {
    throw new Error(`The CLI is not built at ${cliPath}. Run pnpm build first.`);
  }
  const child = spawn(process.execPath, [cliPath, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk;
  });
  if (isClosingAtOnce) {
    child.stdout.destroy();
  } else {
    child.stdout.once('data', () => child.stdout.destroy());
  }
  const [exitCode] = (await once(child, 'exit')) as [number | null];
  return { exitCode, stderr };
}

describe('the CLI with a stdout reader that closes early (release 0.1)', () => {
  it.each([
    ['--help, closed before any write', ['--help'], true],
    ['schema (the 340 KB config schema), closed after the first chunk', ['schema'], false],
  ])(
    '%s exits 0 with nothing on stderr, never an EPIPE stack trace',
    async (_case, args, isClosingAtOnce) => {
      const run = await runIntoClosedReader(args, isClosingAtOnce);

      expect(run).toEqual({ exitCode: 0, stderr: '' });
    },
  );
});
