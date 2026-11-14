/**
 * Test support of the target-go package (not shipped, not under `src/`): the offline `go` runs the
 * process specs share. It lives outside `src/` because a target's source may not import the core or
 * the tools.
 */
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { ToolchainKind } from '@stainlex/writer-kit';

import { EnvService, ToolchainService } from '../../../core/src/index.js';
import type { ISeedEnvironment } from '../../../../tools/interfaces/seed-plan.interface.ts';
import { planGoSeed } from '../../../../tools/seed-go-modules.mjs';

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const toolchain = new ToolchainService(new EnvService());
const execFileText = promisify(execFile);

/**
 * Runs a Go command in a directory against the seeded module cache, offline, and resolves with its
 * stdout, rejecting on a non-zero exit. Unlike `execFileSync` it leaves the worker's event loop free:
 * a cold build outlasts birpc's 60 s RPC timeout, and a blocked worker makes vitest report an
 * unhandled `onTaskUpdate` error and exit 1.
 *
 * @param directory - the module's root.
 * @param args - the `go` arguments.
 * @param overrides - variables that replace the offline environment's, such as `GOTOOLCHAIN` set to
 *   a seeded toolchain (`go1.22.12`) in place of `local`; none by default.
 * @returns the command's standard output.
 */
export async function runGoOffline(
  directory: string,
  args: readonly string[],
  overrides: ISeedEnvironment = {},
): Promise<string> {
  const { stdout } = await execFileText(toolchain.resolve(ToolchainKind.go), args, {
    cwd: directory,
    env: new EnvService().resolveChildEnvironment({
      ...planGoSeed(repositoryRoot).offlineEnv,
      ...overrides,
    }),
    encoding: 'utf8',
  });
  return stdout;
}
