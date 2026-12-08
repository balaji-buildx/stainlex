import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { ISurfaceBuild } from '../interfaces/i-surface-build.js';
import type { ISurfaceFixture } from '../interfaces/i-surface-fixture.js';
import {
  anthropicSurface,
  isaacusSurface,
  oneBusAwaySurface,
  refusalReasons,
  surfaceFixtures,
} from '../test-support/python-surface-fixtures.spec-support.js';
import { checklistItemNames } from '../test-support/python-surface-pins.spec-support.js';
import {
  buildSurface,
  buildSurfaceModel,
  listPinnedFiles,
  readPinnedFile,
  readReference,
  repositoryRoot,
} from '../test-support/python-surface.spec-support.js';
import { createTestTypesServices } from './python-fixture.spec-support.js';

const { pythonLayoutService } = createTestTypesServices();

/** The refusal ledger of each full config, by fixture name. */
const refusalLedger = JSON.parse(
  readFileSync(join(repositoryRoot, 'test/fixtures/target-python/surface/refusals.json'), 'utf8'),
) as Readonly<Record<string, readonly string[]>>;

/** Each build, made once per fixture and reduction and shared by the tests that read it. */
const builds = new Map<string, Promise<ISurfaceBuild>>();

/**
 * Builds a checklist SDK once.
 *
 * @param fixture - the checklist SDK.
 * @param isReduced - whether the recorded reduction applies.
 * @returns the shared build.
 */
function requireBuild(fixture: ISurfaceFixture, isReduced: boolean): Promise<ISurfaceBuild> {
  const key = `${fixture.name}:${String(isReduced)}`;
  const cached = builds.get(key) ?? buildSurface(fixture, isReduced);
  builds.set(key, cached);
  return cached;
}

/**
 * Builds the reduced SDK and returns its files, failing when it is not written.
 *
 * @param fixture - a checklist SDK with a reduction.
 * @returns the written files by path.
 */
async function requireWrittenFiles(fixture: ISurfaceFixture): Promise<ReadonlyMap<string, string>> {
  const { files, refusals } = await requireBuild(fixture, true);
  if (files === null) {
    throw new Error(`${fixture.name} is not written: ${refusals.join('; ')}`);
  }
  return files;
}

/**
 * Lists a file's lines without their indentation.
 *
 * @param content - the file's text.
 * @returns the trimmed lines.
 */
function listTrimmedLines(content: string): string[] {
  return content.split('\n').map((line) => line.trim());
}

/**
 * Reads the class names a `_exceptions.py` declares at top level.
 *
 * @param content - the module's text.
 * @returns the names, in file order.
 */
function listClassNames(content: string): string[] {
  return [...content.matchAll(/^class (\w+)\(/gm)].map(([, name]) => name ?? '');
}

/**
 * Lists the pinned modules the written SDK should have: the pinned `.py` files, less those the
 * reduction removes and the stale ones (each listed one by one), each listed naming gap under the
 * name stainlex writes, plus the newer runtime vintage's modules.
 *
 * @param fixture - a written checklist SDK.
 * @returns the module paths below `src/<pkg>/`, sorted.
 */
function listExpectedModules(fixture: ISurfaceFixture): string[] {
  const removed = new Set([...fixture.removedModules, ...fixture.staleModules]);
  const renamed = new Map(fixture.moduleNameGaps.map(({ pinned, written }) => [pinned, written]));
  return [
    ...listPinnedFiles(fixture)
      .filter((path) => path.endsWith('.py') && !removed.has(path))
      .map((path) => renamed.get(path) ?? path),
    ...fixture.runtimeVintageModules,
  ].sort();
}

/**
 * Lists the `.py` modules a written SDK has below `src/<pkg>/`.
 *
 * @param fixture - a written checklist SDK.
 * @param files - its files by path.
 * @returns the module paths below `src/<pkg>/`, sorted.
 */
function listWrittenModules(
  fixture: ISurfaceFixture,
  files: ReadonlyMap<string, string>,
): string[] {
  const prefix = `src/${fixture.packageName}/`;
  return [...files.keys()]
    .filter((path) => path.startsWith(prefix) && path.endsWith('.py'))
    .map((path) => path.slice(prefix.length))
    .sort();
}

/**
 * Lists the written modules of a trimmed config that the pinned SDK lacks, each listed naming gap
 * read under the pinned name.
 *
 * @param fixture - a written checklist SDK built from a trimmed config.
 * @param written - its written modules.
 * @returns the modules no pinned module stands for; none when every one is the pinned SDK's.
 */
function listUnpinnedModules(fixture: ISurfaceFixture, written: readonly string[]): string[] {
  const pinned = new Set([...listPinnedFiles(fixture), ...fixture.runtimeVintageModules]);
  const renamed = new Map(
    fixture.moduleNameGaps.map(({ pinned: name, written: path }) => [path, name]),
  );
  return written.filter((path) => !pinned.has(renamed.get(path) ?? path));
}

/**
 * Counts how often a trimmed line occurs in a file.
 *
 * @param content - the file's text.
 * @param text - the trimmed line.
 * @returns the count.
 */
function countLine(content: string, text: string): number {
  return listTrimmedLines(content).filter((line) => line === text).length;
}

describe('F22 acceptance 2: the structural checklist against the pinned Python SDKs', () => {
  describe.each(surfaceFixtures)('$name', (fixture) => {
    const sha = readReference(fixture).tests.commit.slice(0, 7);

    it(`the src/<pkg>/ module names are the pinned SDK's (@${sha}), the listed gaps, stale and vintage modules aside`, async () => {
      const files = await requireWrittenFiles(fixture);
      const written = listWrittenModules(fixture, files);

      expect(listPinnedFiles(fixture)).toEqual(
        expect.arrayContaining([
          ...fixture.moduleNameGaps.map(({ pinned }) => pinned),
          ...fixture.staleModules,
        ]),
      );
      expect(written).toEqual(
        expect.arrayContaining(fixture.moduleNameGaps.map((gap) => gap.written)),
      );
      if (fixture.isTrimmedConfig) {
        expect(listUnpinnedModules(fixture, written)).toEqual([]);
      } else {
        expect(written).toEqual(listExpectedModules(fixture));
      }
    });

    it(`the exception class names are the pinned _exceptions.py's (@${sha}), its own classes aside (topic 9)`, async () => {
      const files = await requireWrittenFiles(fixture);
      const written = files.get(`src/${fixture.packageName}/_exceptions.py`) ?? '';
      const pinned = listClassNames(readPinnedFile(fixture, '_exceptions.py'));

      expect(pinned).toEqual(expect.arrayContaining([...fixture.customExceptionClasses]));
      expect(listClassNames(written)).toEqual(
        pinned.filter((name) => !fixture.customExceptionClasses.includes(name)),
      );
    });

    it(`the cited lines read as cited in the pinned SDK (@${sha})`, () => {
      const pinnedLines = fixture.checklist.flatMap(({ lines }) => lines);
      for (const { path, line, text } of pinnedLines) {
        const pinned = listTrimmedLines(readPinnedFile(fixture, path))[line - 1];
        expect(pinned, `${path}:${String(line)}@${sha}`).toBe(text);
      }
    });

    it('the full config: every refusal is listed in the ledger with its F22 reason', async () => {
      const { refusals } = await requireBuild(fixture, false);

      expect(refusals).toEqual(refusalLedger[fixture.name]);
      for (const refusal of refusals) {
        expect(refusalReasons.has(refusal.split(': ').at(-1) ?? ''), refusal).toBe(true);
      }
    });
  });

  it('no checklist SDK is left refused: each one names the resources it drops, none since task 480', () => {
    expect(surfaceFixtures.filter(({ droppedResources }) => droppedResources === null)).toEqual([]);
  });

  describe('onebusaway, written whole (task 478 wrote its api_key)', () => {
    const fixture = oneBusAwaySurface;

    it('the whole config is written with no refusal', async () => {
      const { refusals, files } = await requireBuild(fixture, false);

      expect(refusals).toEqual([]);
      expect(files).not.toBeNull();
    });

    it.each(fixture.checklist)(
      '$item: each cited line of O @b90fe1f is written',
      async ({ lines }) => {
        const files = await requireWrittenFiles(fixture);
        for (const { path, line, text } of lines) {
          const written = files.get(`src/${fixture.packageName}/${path}`) ?? '';
          expect(listTrimmedLines(written), `${path}:${String(line)}@b90fe1f`).toContain(text);
        }
      },
    );
  });

  describe('anthropic, written whole (task 480 wrote its inline aliases, union list params and map objects)', () => {
    const fixture = anthropicSurface;

    it('the one-way module check has a floor: each model the derived config declares is written, in its module or its params twin', async () => {
      const model = await buildSurfaceModel(fixture, true);
      const written = listWrittenModules(fixture, await requireWrittenFiles(fixture));
      const unwritten = model.models
        .filter((definition) => {
          const path = pythonLayoutService.toModelModulePath(definition, model.casing).join('/');
          return !written.includes(`${path}.py`) && !written.includes(`${path}_param.py`);
        })
        .map(({ name }) => name);

      expect(model.models.length).toBeGreaterThan(0);
      expect(unwritten).toEqual([]);
    });

    it('the derived anthropic_beta model types betas as A does (A types/model_list_params.py:33@40155da)', async () => {
      const files = await requireWrittenFiles(fixture);
      const betas =
        'betas: Annotated[List[AnthropicBetaParam], PropertyInfo(alias="anthropic-beta")]';
      const pinned = listTrimmedLines(readPinnedFile(fixture, 'types/model_list_params.py'));
      const written = files.get(`src/${fixture.packageName}/types/model_list_params.py`) ?? '';

      expect(pinned[32]).toBe(betas);
      expect(listTrimmedLines(written)).toContain(betas);
      expect(files.has(`src/${fixture.packageName}/types/anthropic_beta_param.py`)).toBe(true);
    });

    it('the whole config is written with no refusal', async () => {
      const { refusals, files } = await requireBuild(fixture, false);

      expect(refusals).toEqual([]);
      expect(files).not.toBeNull();
    });

    it.each(fixture.checklist)(
      '$item: each cited line of A @40155da is written',
      async ({ lines }) => {
        const files = await requireWrittenFiles(fixture);
        for (const { path, line, text } of lines) {
          const written = files.get(`src/${fixture.packageName}/${path}`) ?? '';
          expect(listTrimmedLines(written), `${path}:${String(line)}@40155da`).toContain(text);
        }
      },
    );
  });

  describe('isaacus, written whole (task 475 wrote its sub-resources)', () => {
    const fixture = isaacusSurface;

    it('the whole config is written with no refusal', async () => {
      const { refusals, files } = await requireBuild(fixture, true);

      expect(refusals).toEqual([]);
      expect(files).not.toBeNull();
    });

    it.each(fixture.checklist)(
      '$item: each cited line of I @12b6674 is written',
      async ({ lines }) => {
        const files = await requireWrittenFiles(fixture);
        for (const { path, line, text } of lines) {
          const written = files.get(`src/${fixture.packageName}/${path}`) ?? '';
          expect(listTrimmedLines(written), `${path}:${String(line)}@12b6674`).toContain(text);
        }
      },
    );

    it(`${checklistItemNames.requestArguments}: every written method has them, sub-resources' too, as often as in I (resources/embeddings.py:57-60@12b6674)`, async () => {
      const files = await requireWrittenFiles(fixture);
      const argumentLines = fixture.checklist
        .filter(({ item }) => item === checklistItemNames.requestArguments)
        .flatMap(({ lines }) => lines);
      const resources = [
        'embeddings',
        'rerankings',
        'enrichments',
        'classifications/universal',
        'extractions/qa',
      ];
      for (const resource of resources) {
        const path = `resources/${resource}.py`;
        const written = files.get(`src/${fixture.packageName}/${path}`) ?? '';
        const pinned = readPinnedFile(fixture, path);
        for (const { text } of argumentLines) {
          expect(countLine(written, text), `${path}: ${text}`).toBe(countLine(pinned, text));
          expect(countLine(written, text)).toBeGreaterThan(0);
        }
      }
    });

    it(`${checklistItemNames.autoPaging}: I has no paginated method, so neither I nor stainlex has pagination.py (topic 8)`, async () => {
      const files = await requireWrittenFiles(fixture);

      expect(listPinnedFiles(fixture)).not.toContain('pagination.py');
      expect(files.has(`src/${fixture.packageName}/pagination.py`)).toBe(false);
    });
  });
});
