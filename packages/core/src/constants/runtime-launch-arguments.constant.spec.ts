import { join } from 'node:path';

import type { IDriverRunRequest } from '@stainlex/conformance';
import { ToolchainKind } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { resolveRuntimeLaunchArguments } from './runtime-launch-arguments.constant.js';

const fixtureRoot = join('fixtures', 'basic');
const runDirectory = join(fixtureRoot, 'runs', 'harness--smoke');

/**
 * Builds a driver run request on one executable, with a scripted server on a non-default port.
 *
 * @param executable - the runtime executable.
 * @returns the request.
 */
function requestOn(executable: string): IDriverRunRequest {
  return {
    directory: fixtureRoot,
    runKey: 'harness--smoke',
    executable,
    command: { command: 'driver.js', toolchain: ToolchainKind.nodePackage, args: [] },
    input: {
      serverOrigin: 'http://127.0.0.1:43210',
      fixtureHostSuffix: '.conformance.invalid',
      clientOptions: {},
      calls: [],
    },
    environment: {},
    timeoutMs: 1_000,
  };
}

describe('resolveRuntimeLaunchArguments', () => {
  it.each(['/usr/bin/deno', '/c/tools/deno.exe', '/opt/DENO.EXE'])(
    'runs %s with read on the fixture root, write on the run folder, net on the scripted server only, and env',
    (executable) => {
      expect(resolveRuntimeLaunchArguments(requestOn(executable), runDirectory)).toEqual([
        'run',
        `--allow-read=${fixtureRoot}`,
        `--allow-write=${runDirectory}`,
        '--allow-net=127.0.0.1:43210',
        '--allow-env',
      ]);
    },
  );

  it.each(['/usr/bin/node', '/c/nvm/v20.19.5/node.exe', '/home/ci/.bun/bin/bun'])(
    'runs %s with no launch arguments',
    (executable) => {
      expect(resolveRuntimeLaunchArguments(requestOn(executable), runDirectory)).toEqual([]);
    },
  );
});
