import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IPublishScriptRun } from '../interfaces/i-publish-script-run.js';

/**
 * The `uv` stub: records each call as `uv <arguments>`; `uv build` writes `dist/stub-1.0.0.whl`; and
 * `uv publish` records `uv-publish-token-env set` when `UV_PUBLISH_TOKEN` is in its environment,
 * never the token's value.
 */
const uvStub = `#!/usr/bin/env bash
echo "uv $*" >> "$STUB_LOG"
if [[ "$1" == "build" ]]; then
  mkdir -p dist
  echo wheel > dist/stub-1.0.0.whl
fi
if [[ "$1" == "publish" && -n "\${UV_PUBLISH_TOKEN:-}" ]]; then
  echo "uv-publish-token-env set" >> "$STUB_LOG"
fi
exit 0
`;

/**
 * A scratch SDK root, `<scratch>/sdk`, holding the script and a stale `dist/old-0.9.0.whl`, with the
 * `uv` stub in `<scratch>/stubs`, the call log at `<scratch>/calls.log` and the run's `HOME` at
 * `<scratch>/home`.
 *
 * @param script - the text of `bin/publish-pypi`.
 * @returns the scratch directory.
 */
export function createScratchPypiSdk(script: string): string {
  const scratch = mkdtempSync(join(tmpdir(), 'stainlex-publish-pypi-'));
  mkdirSync(join(scratch, 'sdk/bin'), { recursive: true });
  mkdirSync(join(scratch, 'sdk/dist'));
  mkdirSync(join(scratch, 'stubs'));
  mkdirSync(join(scratch, 'home'));
  writeFileSync(join(scratch, 'sdk/bin/publish-pypi'), script);
  writeFileSync(join(scratch, 'sdk/dist/old-0.9.0.whl'), 'stale');
  writeFileSync(join(scratch, 'stubs/uv'), uvStub, { mode: 0o755 });
  writeFileSync(join(scratch, 'calls.log'), '');
  return scratch;
}

/**
 * Runs `bash ./bin/publish-pypi` in the scratch SDK, with only the stub and the system tools on
 * `PATH`, so no real uv and no network is reached.
 *
 * @param scratch - the scratch directory from {@link createScratchPypiSdk}.
 * @param credentials - `PYPI_TOKEN` or `ACTIONS_ID_TOKEN_REQUEST_TOKEN`, as the job would set them.
 * @returns the run, and the calls the stub recorded, one per line.
 * @remarks
 * A launcher script sets the environment, so the spec never reads `process.env`: it drops any
 * credential the machine has, then exports the stub's settings, `HOME` and the given credentials.
 */
export function runPypiPublishScript(
  scratch: string,
  credentials: Readonly<Record<string, string>>,
): IPublishScriptRun {
  const toPosix = (path: string): string => path.replaceAll('\\', '/');
  const exports = Object.entries({
    ...credentials,
    HOME: toPosix(join(scratch, 'home')),
    STUB_LOG: toPosix(join(scratch, 'calls.log')),
  }).map(([name, value]) => `export ${name}='${value}'`);
  const launcherPath = join(scratch, 'launch');
  writeFileSync(
    launcherPath,
    [
      'unset PYPI_TOKEN UV_PUBLISH_TOKEN ACTIONS_ID_TOKEN_REQUEST_TOKEN',
      ...exports,
      `stubs='${toPosix(join(scratch, 'stubs'))}'`,
      'if command -v cygpath > /dev/null; then stubs="$(cygpath -u "$stubs")"; fi',
      'PATH="$stubs:/usr/bin:/bin" exec bash ./bin/publish-pypi',
      '',
    ].join('\n'),
  );
  const run = spawnSync('bash', [toPosix(launcherPath)], {
    cwd: join(scratch, 'sdk'),
    encoding: 'utf8',
  });
  const calls = readFileSync(join(scratch, 'calls.log'), 'utf8').split('\n').filter(Boolean);
  return { run, calls };
}
