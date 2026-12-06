import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';

import type { IReferenceFixture } from '../../../../../test/reference/interfaces/i-reference-fixture.js';
import { buildFixtureModel } from '../../test/fixture-model.js';
import { createGoModule } from '../go.module.js';
import type { IGoSurfaceBuild } from '../interfaces/i-go-surface-build.js';
import type { IGoSurfaceFixture } from '../interfaces/i-go-surface-fixture.js';
import type { GoWriter } from '../services/go.writer.js';

/** The repository root, which the fixtures' paths are relative to. */
export const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/** Where `pnpm reference:fetch` caches the pinned specs and SDK sources (never committed). */
const referenceCache = join(repositoryRoot, 'test', 'reference', '.cache');

/** The generator version stamped into the written files' headers. */
const generatorVersion = '0.0.0-spec';

/**
 * Reads a fixture's `reference.json`: the pinned spec, when there is one, and the pinned SDK commit.
 *
 * @param fixture - the checklist SDK.
 * @returns the reference fixture.
 */
export function readReference(fixture: IGoSurfaceFixture): IReferenceFixture {
  const path = join(
    repositoryRoot,
    'test',
    'reference',
    fixture.referenceDirectory,
    'reference.json',
  );
  return JSON.parse(readFileSync(path, 'utf8')) as IReferenceFixture;
}

/**
 * Resolves a path below the reference cache.
 *
 * @param path - the path below `test/reference/.cache/`.
 * @returns the absolute path.
 * @throws Error naming `pnpm reference:fetch` when it is not cached: a pinned fixture is never skipped.
 */
function requireCached(path: string): string {
  const file = join(referenceCache, path);
  if (!existsSync(file)) {
    throw new Error(
      `${path} is not cached at ${file}. Run pnpm reference:fetch once (it needs the network); this spec never fetches.`,
    );
  }
  return file;
}

/**
 * Resolves the pinned SDK's module root in the cache.
 *
 * @param fixture - the checklist SDK.
 * @returns the absolute directory.
 */
function requirePinnedModule(fixture: IGoSurfaceFixture): string {
  return requireCached(readReference(fixture).tests.cacheDirectory);
}

/**
 * Reads one file of the pinned SDK.
 *
 * @param fixture - the checklist SDK.
 * @param path - the file's path from the module root.
 * @returns its text.
 */
export function readPinnedFile(fixture: IGoSurfaceFixture, path: string): string {
  return readFileSync(join(requirePinnedModule(fixture), path), 'utf8');
}

/**
 * Lists every `.go` file of the pinned SDK, as POSIX paths from the module root, sorted.
 *
 * @param fixture - the checklist SDK.
 * @returns the paths.
 */
export function listPinnedGoFiles(fixture: IGoSurfaceFixture): string[] {
  const directory = requirePinnedModule(fixture);
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.go'))
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/**
 * Reads the pinned spec from the cache, checking its SHA-256 against the pin.
 *
 * @param fixture - the checklist SDK.
 * @returns the spec's text.
 * @throws Error when the fixture pins no spec or the cached spec does not match its pin.
 */
function readPinnedSpec(fixture: IGoSurfaceFixture): string {
  const { specCacheFile, specSha256 } = readReference(fixture);
  if (specCacheFile === undefined || specSha256 === undefined) {
    throw new Error(`${fixture.referenceDirectory} pins no spec`);
  }
  const spec = readFileSync(requireCached(specCacheFile), 'utf8');
  const sha256 = createHash('sha256').update(spec).digest('hex');
  if (sha256 !== specSha256) {
    throw new Error(`${specCacheFile} has SHA-256 ${sha256}, not the pinned ${specSha256}`);
  }
  return spec;
}

/**
 * Writes the config a fixture builds: the committed one, with its `go` target block added under
 * `targets:` when the fixture names one.
 *
 * @param fixture - a checklist SDK with a config.
 * @param configPath - the fixture's committed config, relative to the repository root.
 * @returns the config's text.
 */
function buildConfigText(fixture: IGoSurfaceFixture, configPath: string): string {
  const committed = readFileSync(join(repositoryRoot, configPath), 'utf8').replace(/\r\n/g, '\n');
  return fixture.goTargetOverlay === null
    ? committed
    : committed.replace(/^targets:\n/m, `targets:\n${fixture.goTargetOverlay}\n`);
}

/**
 * Builds the Go writer on the SDK model's own namer, as the composition root does.
 *
 * @returns the Go writer.
 */
function createGoWriter(): GoWriter {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  return createGoModule(modelNamingService).goWriter;
}

/**
 * Builds a checklist SDK through the real pipeline and the Go writer: it inspects the model, and
 * writes it when nothing is refused. Nothing touches the network.
 *
 * @param fixture - a checklist SDK with a config and a pinned spec.
 * @returns the refusals and, when written, the files.
 * @throws Error when the fixture has no config to build.
 */
export async function buildGoSurface(fixture: IGoSurfaceFixture): Promise<IGoSurfaceBuild> {
  if (fixture.configPath === null) {
    throw new Error(`${fixture.name} has no config to build`);
  }
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-go-surface-'));
  try {
    writeFileSync(join(directory, 'stainless.yml'), buildConfigText(fixture, fixture.configPath));
    writeFileSync(join(directory, 'openapi.yml'), readPinnedSpec(fixture));
    const model = await buildFixtureModel(directory, ['go']);
    const goWriter = createGoWriter();
    const refusals = goWriter.inspect(model).shapes.map(({ description }) => description);
    if (refusals.length > 0) {
      return { refusals, files: null };
    }
    const files = await goWriter.write(model, { generatorVersion });
    return { refusals, files: new Map(files.map(({ path, content }) => [path, content])) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
