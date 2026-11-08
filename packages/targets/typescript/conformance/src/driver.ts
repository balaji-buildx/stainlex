import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { runCalls } from './call-runner';
import { installFetchGuard } from './fetch-guard';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { IDriverReport } from './interfaces/i-driver-report';
import type { ISdkModule } from './interfaces/i-sdk-module';
import { installWebSocketGuard } from './ws-guard';

/**
 * The fixture root. The driver is compiled to `<root>/build/conformance/src/driver.js`, three levels
 * below it, and run as CommonJS (`build/package.json`), so `__dirname` is available.
 */
const fixtureRoot = resolve(__dirname, '..', '..', '..');

/** The built SDK, `<root>/build/sdk`: its `src/` holds the modules, and `ws` resolves from it. */
const sdkDirectory = join(fixtureRoot, 'build', 'sdk');

/**
 * The conformance driver's entry: runs one scenario's calls through the fixture's SDK and writes the
 * report.
 *
 * @remarks
 * - The input is read from `argv[2]`, and the report is written to `argv[3]`, a file rather than
 *   stdout, because the runner keeps only a capped tail of the output (builder's call H-2).
 * - The name map is read from `<root>/conformance/name-map.json`.
 * - The run's folder is the input file's, `runs/<key>/`: `downloadToFile` writes there.
 * - The fetch guard and the `ws` guard (MB-9) are installed first, and only then is the SDK imported,
 *   so no SDK code runs before the guards are in place. Both record into the same origins.
 * - A `webSocketSession` call imports its class's module from `build/sdk/src/` with a dynamic
 *   `import()`.
 * - The process exits 0 once the report is written, because a call's error is an outcome. A missing
 *   argument, an unreadable file or an SDK that fails to load rejects instead, which exits non-zero.
 */
async function runDriver(): Promise<void> {
  const [inputPath, reportPath] = process.argv.slice(2);

  if (inputPath === undefined || reportPath === undefined) {
    throw new Error('usage: driver.js <input.json> <report.json>');
  }

  const input = JSON.parse(readFileSync(inputPath, 'utf8')) as IDriverInput;
  const nameMap = JSON.parse(
    readFileSync(join(fixtureRoot, 'conformance', 'name-map.json'), 'utf8'),
  ) as IConformanceNameMap;
  const origins = installFetchGuard(input.serverOrigin, input.fixtureHostSuffix);
  installWebSocketGuard(origins, input.serverOrigin, input.fixtureHostSuffix, sdkDirectory);
  const sdk = (await import(join(sdkDirectory, 'src', 'index'))) as ISdkModule;
  const run = await runCalls(sdk, nameMap, input, {
    runDirectory: dirname(inputPath),
    importSdkModule: (modulePath) => import(join(sdkDirectory, 'src', modulePath)),
    now: () => Date.now(),
  });
  const report: IDriverReport = { ...run, ...origins };

  writeFileSync(reportPath, JSON.stringify(report));
}

void runDriver();
