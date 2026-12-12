import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { createStainlexCore } from '@stainlex/core';
import { MonitorBundleTarget, type IMonitorDataModule } from '@stainlex/monitor';

import { buildMonitorRuntimes } from '../../tools/bundle-monitor-runtimes.mjs';
import type {
  ILambdaAcceptanceBundle,
  ILambdaAcceptanceBundleRequest,
} from '../interfaces/i-lambda-acceptance-bundle.js';

/**
 * Builds the real runtimes into `<scratchRoot>/runtime`, as `pnpm build` does, so no prior build is needed (1023, P15).
 *
 * @param scratchRoot - the spec's scratch directory.
 * @returns the directory holding `aws-lambda/index.mjs`, which `monitor bundle` copies.
 */
export async function buildScratchRuntimes(scratchRoot: string): Promise<string> {
  const runtimeDirectory = join(scratchRoot, 'runtime');
  await buildMonitorRuntimes(runtimeDirectory);
  return runtimeDirectory;
}

/**
 * Copies a check fixture into the scratch directory with each `__NAME__` placeholder replaced by an origin, because a
 * scripted server's port is only known once it runs and an environment's `baseUrl` takes no `{{env.NAME}}`.
 *
 * @param fixtureDirectory - the fixture's check directory.
 * @param destination - where the filled copy goes.
 * @param origins - the origin each placeholder stands for, by placeholder name (`PRIMARY_ORIGIN` for `__PRIMARY_ORIGIN__`).
 */
function copyFilledFixture(
  fixtureDirectory: string,
  destination: string,
  origins: Readonly<Record<string, string>>,
): void {
  cpSync(fixtureDirectory, destination, { recursive: true });
  for (const file of readdirSync(destination)) {
    const path = join(destination, file);
    const filled = Object.entries(origins).reduce(
      (text, [name, origin]) => text.replaceAll(`__${name}__`, origin),
      readFileSync(path, 'utf8'),
    );
    writeFileSync(path, filled);
  }
}

/**
 * Runs `monitor bundle --target aws-lambda` through core, as the CLI does, and imports the bundle's data module.
 *
 * @param request - the scratch directory, the runtimes, the check fixture and its origins, the bundle's name and the
 *   seeded Deno.
 * @returns the bundle: its directory, the outcome and the imported data module.
 * @throws Error when `monitor bundle` refused, naming its diagnostics.
 */
export async function buildLambdaAcceptanceBundle(
  request: ILambdaAcceptanceBundleRequest,
): Promise<ILambdaAcceptanceBundle> {
  const { scratchRoot, runtimeDirectory, fixtureDirectory, origins, name, deno } = request;
  const directory = join(scratchRoot, name);
  const checkDirectory = join(scratchRoot, `${name}-checks`);
  mkdirSync(scratchRoot, { recursive: true });
  copyFilledFixture(fixtureDirectory, checkDirectory, origins);
  const core = createStainlexCore({
    clock: { now: () => new Date() },
    random: { nextFloat: () => Math.random() },
  });
  const outcome = await core.monitor.bundle({
    target: MonitorBundleTarget.awsLambda,
    checkDirectory,
    outputDirectory: directory,
    buildSource: {
      startDirectory: checkDirectory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
    },
    runtimeDirectory,
    toolchain: { resolve: () => deno?.binary ?? join(scratchRoot, 'no-deno') },
    denoDirectory: deno?.directory ?? join(scratchRoot, 'no-deno-dir'),
  });
  if (outcome.isFailing) {
    throw new Error(
      `monitor bundle refused: ${outcome.diagnostics.map(({ code, message }) => `${code} ${message}`).join('; ')}`,
    );
  }
  const imported: unknown = await import(
    pathToFileURL(join(directory, 'function', 'monitor-data.mjs')).href
  );
  return { directory, outcome, data: imported as IMonitorDataModule };
}
