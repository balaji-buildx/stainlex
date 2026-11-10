import { basename, extname } from 'node:path';

import type { IDriverRunRequest } from '@stainlex/conformance';

/**
 * Says what a runtime's command line starts with before the driver script.
 *
 * @remarks
 * Node and Bun run `<runtime> script.js` as it stands, so they get no arguments. Deno has no such
 * form that works: a bare `deno script.js` runs with no permissions, and the driver's first `require`
 * of its own sibling file then fails with `NotCapable` (read access), which reads like a
 * module-resolution error. So Deno gets `run` and the least permissions the driver needs:
 * - read: the fixture root, where the driver, the built SDK and `name-map.json` live;
 * - write: only the run's own folder, where the report and any downloaded file go;
 * - net: only the scenario's scripted server (`serverOrigin`'s host and port); the driver's fetch and
 *   `ws` guards redirect every fixture-host request there;
 * - env: the isolated environment the runner already restricted to the scenario's `client.env`.
 *
 * @param request - the driver run request: the executable, the fixture root and the scripted server.
 * @param runDirectory - the run's own folder, `<root>/runs/<runKey>`, where the report is written.
 * @returns the arguments to put before the script; none for a runtime that runs a script directly.
 */
export function resolveRuntimeLaunchArguments(
  request: IDriverRunRequest,
  runDirectory: string,
): readonly string[] {
  const runtimeName = basename(request.executable, extname(request.executable)).toLowerCase();
  if (runtimeName !== 'deno') {
    return [];
  }
  return [
    'run',
    `--allow-read=${request.directory}`,
    `--allow-write=${runDirectory}`,
    `--allow-net=${new URL(request.input.serverOrigin).host}`,
    '--allow-env',
  ];
}
