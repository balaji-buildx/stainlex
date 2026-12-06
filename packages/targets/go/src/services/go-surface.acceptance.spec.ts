import { describe, expect, it } from 'vitest';

import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoSurfaceBuild } from '../interfaces/i-go-surface-build.js';
import type { IGoPinnedReference } from '../interfaces/i-go-pinned-reference.js';
import type { IGoSurfaceFixture } from '../interfaces/i-go-surface-fixture.js';
import type { IGoSurfacePinnedLine } from '../interfaces/i-go-surface-pinned-line.js';
import type { IGoSyntheticPagedFixture } from '../interfaces/i-go-synthetic-paged-fixture.js';
import {
  anthropicSurface,
  goChecklistItemNames,
  goSurfaceFixtures,
  hypemanSurface,
  knockSurface,
  oneBusAwaySurface,
} from '../test-support/go-surface-fixtures.spec-support.js';
import {
  anthropicPagedShape,
  knockPagedShape,
} from '../test-support/go-surface-paged.spec-support.js';
import {
  buildGoSurface,
  buildSyntheticSurface,
  listPinnedGoFiles,
  readPinnedFile,
  readReference,
} from '../test-support/go-surface.spec-support.js';

/** The directory the generator never writes (K CONTRIBUTING.md@4b86a0d): custom code, not checked. */
const customCodeDirectory = 'lib/';

/** The per-call options parameter every pinned service method and constructor ends with. */
const perCallOptionsText = 'opts ...option.RequestOption';

/** Each build, made once per fixture and shared by the tests that read it. */
const builds = new Map<string, Promise<IGoSurfaceBuild>>();

/**
 * Builds a checklist SDK once.
 *
 * @param fixture - the checklist SDK.
 * @returns the shared build.
 */
function requireBuild(fixture: IGoSurfaceFixture): Promise<IGoSurfaceBuild> {
  const cached = builds.get(fixture.name) ?? buildGoSurface(fixture);
  builds.set(fixture.name, cached);
  return cached;
}

/**
 * Builds the SDK and returns its files, failing when it is not written.
 *
 * @param fixture - a checklist SDK that builds.
 * @returns the written files by path.
 */
async function requireWrittenFiles(
  fixture: IGoSurfaceFixture,
): Promise<ReadonlyMap<string, string>> {
  const { files, refusals } = await requireBuild(fixture);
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
 * Counts how often a text occurs in a file.
 *
 * @param content - the file's text.
 * @param text - the text.
 * @returns the count.
 */
function countText(content: string, text: string): number {
  return content.split(text).length - 1;
}

/**
 * Lists the written `.go` files, sorted.
 *
 * @param files - the written files by path.
 * @returns their paths.
 */
function listWrittenGoFiles(files: ReadonlyMap<string, string>): string[] {
  return [...files.keys()].filter((path) => path.endsWith('.go')).sort();
}

/**
 * Lists the pinned `.go` files the written SDK should have: every one outside `lib/`, less the
 * listed runtime tests.
 *
 * @param fixture - a written checklist SDK.
 * @returns the paths, sorted.
 */
function listExpectedGoFiles(fixture: IGoSurfaceFixture): string[] {
  const unwritten = new Set(fixture.unwrittenRuntimeTests);
  return listPinnedGoFiles(fixture).filter(
    (path) => !path.startsWith(customCodeDirectory) && !unwritten.has(path),
  );
}

/**
 * Lists the root-package source files of the pinned SDK that take per-call options.
 *
 * @param fixture - a checklist SDK.
 * @returns their paths.
 */
function listPinnedPerCallFiles(fixture: IGoSurfaceFixture): string[] {
  return listPinnedGoFiles(fixture).filter(
    (path) =>
      !path.includes('/') &&
      !path.endsWith('_test.go') &&
      readPinnedFile(fixture, path).includes(perCallOptionsText),
  );
}

/**
 * Checks each pinned line against the pin it cites.
 *
 * @param pinned - the pinned SDK.
 * @param lines - the cited lines.
 * @param sha - the pin's short commit, for the messages.
 */
function expectPinnedLines(
  pinned: IGoPinnedReference,
  lines: readonly IGoSurfacePinnedLine[],
  sha: string,
): void {
  for (const { path, line, text } of lines) {
    const pinnedLine = listTrimmedLines(readPinnedFile(pinned, path))[line - 1];
    expect(pinnedLine, `${path}:${String(line)}@${sha}`).toBe(text);
  }
}

/**
 * Checks that each pinned line is written, in the file of the same path.
 *
 * @param files - the written files by path.
 * @param lines - the cited lines.
 * @param sha - the pin's short commit, for the messages.
 */
function expectWrittenLines(
  files: ReadonlyMap<string, string>,
  lines: readonly IGoSurfacePinnedLine[],
  sha: string,
): void {
  for (const { path, line, text } of lines) {
    expect(listTrimmedLines(files.get(path) ?? ''), `${path}:${String(line)}@${sha}`).toContain(
      text,
    );
  }
}

/**
 * Declares the tests of an SDK written whole from its pin's config: the layout, each cited line,
 * the per-call options and the absent auto-pager.
 *
 * @param fixture - a checklist SDK that builds.
 */
function describeWrittenSurface(fixture: IGoSurfaceFixture): void {
  const sha = readReference(fixture).tests.commit.slice(0, 7);

  it('the whole config is written with no refusal', async () => {
    const { refusals, files } = await requireBuild(fixture);

    expect(refusals).toEqual([]);
    expect(files).not.toBeNull();
  });

  it(`${goChecklistItemNames.packageLayout}: the written .go files are the pinned ones (@${sha}), lib/ and the listed runtime tests aside`, async () => {
    const files = await requireWrittenFiles(fixture);

    expect(listPinnedGoFiles(fixture)).toEqual(
      expect.arrayContaining([...fixture.unwrittenRuntimeTests]),
    );
    expect(listWrittenGoFiles(files)).toEqual(listExpectedGoFiles(fixture));
    expect(files.has('packages/param/param.go')).toBe(fixture.surface === GoSurface.v2);
    expect(files.has('internal/param/field.go')).toBe(fixture.surface === GoSurface.v1);
  });

  it.each(fixture.checklist)(
    `$item: each cited line of the pin @${sha} is written`,
    async ({ lines }) => {
      expectWrittenLines(await requireWrittenFiles(fixture), lines, sha);
    },
  );

  it(`${goChecklistItemNames.perCallOptions}: every root-package file takes them as often as the pin's (@${sha})`, async () => {
    const files = await requireWrittenFiles(fixture);
    const pinnedFiles = listPinnedPerCallFiles(fixture);

    expect(pinnedFiles).toContain('client.go');
    for (const path of pinnedFiles) {
      const written = countText(files.get(path) ?? '', perCallOptionsText);
      expect(written, path).toBe(countText(readPinnedFile(fixture, path), perCallOptionsText));
      expect(written, path).toBeGreaterThan(0);
    }
  });

  it(`${goChecklistItemNames.listAutoPaging}: the pin (@${sha}) has no paged method, so neither it nor stainlex has an auto-pager`, async () => {
    const files = await requireWrittenFiles(fixture);
    const pinnedGoFiles = listPinnedGoFiles(fixture);
    const writtenGoFiles = listWrittenGoFiles(files);

    expect(
      pinnedGoFiles.filter((path) => readPinnedFile(fixture, path).includes('AutoPaging(')),
    ).toEqual([]);
    expect(
      writtenGoFiles.filter((path) => (files.get(path) ?? '').includes('AutoPaging(')),
    ).toEqual([]);
    expect(pinnedGoFiles.some((path) => path.startsWith('packages/pagination/'))).toBe(false);
    expect(writtenGoFiles.some((path) => path.startsWith('packages/pagination/'))).toBe(false);
  });
}

/**
 * Declares the tests of a synthetic paged SDK in a pinned SDK's shape: its `ListAutoPaging`
 * method and auto-pager type are written as the pin has them.
 *
 * @param fixture - the synthetic paged API.
 */
function describeSyntheticPager(fixture: IGoSyntheticPagedFixture): void {
  const sha = readReference(fixture).tests.commit.slice(0, 7);

  it(`the cited lines read as cited in the pinned SDK (@${sha})`, () => {
    expectPinnedLines(fixture, fixture.lines, sha);
  });

  it(`${goChecklistItemNames.listAutoPaging}: the method and the auto-pager type are written as the pin @${sha} has them`, async () => {
    const { refusals, files } = await buildSyntheticSurface(fixture);

    expect(refusals).toEqual([]);
    expectWrittenLines(files ?? new Map<string, string>(), fixture.lines, sha);
  });
}

describe('F23 acceptance 2: the structural checklists against the pinned Go SDKs', () => {
  describe.each(goSurfaceFixtures)('$name', (fixture) => {
    const sha = readReference(fixture).tests.commit.slice(0, 7);

    it(`the cited lines read as cited in the pinned SDK (@${sha})`, () => {
      expectPinnedLines(
        fixture,
        fixture.checklist.flatMap(({ lines }) => lines),
        sha,
      );
    });
  });

  describe.each([hypemanSurface, oneBusAwaySurface])(
    '$name, written whole',
    describeWrittenSurface,
  );

  describe.each([anthropicPagedShape, knockPagedShape])(
    'ListAutoPaging in the shape of $name',
    describeSyntheticPager,
  );

  describe('anthropic-sdk-go, owned by phase 3 (D112)', () => {
    it('the build is refused, models.list (the one ListAutoPaging method A @80df704 shows here) among the refusals', async () => {
      const { refusals, files } = await requireBuild(anthropicSurface);

      expect(files).toBeNull();
      expect(refusals).toContain('method models.list: header parameter anthropic-beta');
    });
  });

  describe('knock-go, not built: no pinned spec', () => {
    it('K @4b86a0d pins no spec, as no spec revision reproduces its openapi_spec_hash (reference-sdks-v2 §4)', () => {
      const { specCacheFile, specSha256 } = readReference(knockSurface);

      expect(knockSurface.configPath).toBeNull();
      expect(specCacheFile).toBeUndefined();
      expect(specSha256).toBeUndefined();
    });
  });
});
