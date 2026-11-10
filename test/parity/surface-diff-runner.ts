import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';

import { expect } from 'vitest';

import { SurfaceDifferenceClass } from './enums/surface-difference-class.enum.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { ISdkSurface } from './interfaces/i-sdk-surface.js';
import type { ISurfaceChecklistRow } from './interfaces/i-surface-checklist-row.js';
import type { ISurfaceDiffCase } from './interfaces/i-surface-diff-case.js';
import type { ParityWorkspace } from './parity-workspace.js';
import { checkStructuralChecklist } from './surface-checklist.ts';
import { classifySurfaceDifferences } from './surface-classifier.ts';
import { diffSurfaces } from './surface-diff.ts';
import { extractSurface } from './surface-extractor.ts';
import type { SurfaceRunner } from './surface-runner.js';
import { compareOrdinal } from './surface-type-text.ts';

/** A TypeScript source file, not a declaration file. */
const sourceFilePattern = /(?<!\.d)\.[cm]?ts$/;

/** The scratch file the actual classed list is written to, to review and commit. */
const actualDifferencesFile = 'surface-differences.actual.json';

/** The scratch file the checklist rows are written to. */
const checklistFile = 'surface-checklist.json';

/** Resolves the reference package from the repository's `node_modules`. */
const nodeRequire = createRequire(import.meta.url);

/**
 * Lists a `src/` directory's TypeScript sources, relative, with `/` separators and without their
 * extension, the way the extractor names modules.
 *
 * @param directory - the `src/` directory.
 * @returns the module paths, sorted.
 */
function listSourceModules(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((path) => sourceFilePattern.test(path))
    .map((path) => path.split(sep).join('/').replace(sourceFilePattern, ''))
    .sort(compareOrdinal);
}

/**
 * Extracts one SDK's surface, with its `src/` directory listed as its files: the layout row
 * compares every source file, not only those the entry reaches.
 *
 * @param entryPath - the SDK's entry module.
 * @param sourceDirectory - its `src/` directory.
 * @returns the surface.
 */
function extractWithLayout(entryPath: string, sourceDirectory: string): ISdkSurface {
  return { ...extractSurface(entryPath), files: listSourceModules(sourceDirectory) };
}

/**
 * Formats the classed list, as the committed file holds it.
 *
 * @param differences - the classed differences.
 * @returns the JSON text, LF-terminated.
 */
function formatDifferences(differences: readonly IClassifiedSurfaceDifference[]): string {
  return `${JSON.stringify(differences, null, 2)}\n`;
}

/**
 * Runs output parity check 2 (see {@link ISurfaceDiffCase}).
 */
export class SurfaceDiffRunner {
  /**
   * @param workspace - builds the generated SDK and reads the committed list.
   * @param surfaceRunner - gives the `api.md` names no spec component names.
   */
  constructor(
    private readonly workspace: ParityWorkspace,
    private readonly surfaceRunner: SurfaceRunner,
  ) {}

  /**
   * Runs one surface diff case. The classed list and the checklist are written to the scratch
   * directory first, so a failing run can be reviewed and its list committed.
   *
   * @param diffCase - the case.
   * @returns a line counting the differences by class, and the checklist rows that hold.
   * @throws an assertion error when a difference is unclassed, the list differs from the committed
   *   one, a *fix* row remains or a checklist row does not hold; or an error when the build failed.
   */
  async run(diffCase: ISurfaceDiffCase): Promise<string> {
    const build = await this.workspace.buildCompileSdk(diffCase.config);
    if (build.exitCode !== 0) {
      throw new Error(`The ${diffCase.config} build failed:\n${build.output.slice(-2_000)}`);
    }
    // The package's main entry sits at its root; its exports map gives no `./package.json`.
    const referenceRoot = dirname(nodeRequire.resolve(diffCase.referencePackage));
    const generatedRoot = join(this.workspace.compileSdkPath, 'src');
    const reference = extractWithLayout(
      join(referenceRoot, 'index.d.ts'),
      join(referenceRoot, 'src'),
    );
    const generated = extractWithLayout(join(generatedRoot, 'index.ts'), generatedRoot);
    const differences = classifySurfaceDifferences(
      diffSurfaces(reference, generated),
      diffCase.rules,
      this.surfaceRunner.listApiMdNamesWithoutComponent(),
    );
    const checklist = checkStructuralChecklist(reference, generated, differences);
    this.workspace.writeScratchFile(actualDifferencesFile, formatDifferences(differences));
    this.workspace.writeScratchFile(checklistFile, `${JSON.stringify(checklist, null, 2)}\n`);
    this.assertHolds(diffCase, differences, checklist);
    return describeOutcome(differences, checklist);
  }

  /**
   * Checks the case's four conditions, in order of what a reader acts on first.
   *
   * @param diffCase - the case.
   * @param differences - the classed differences.
   * @param checklist - the checklist rows.
   */
  private assertHolds(
    diffCase: ISurfaceDiffCase,
    differences: readonly IClassifiedSurfaceDifference[],
    checklist: readonly ISurfaceChecklistRow[],
  ): void {
    const unclassed = differences.filter((difference) => difference.ruleId === null);
    expect(unclassed, 'differences no rule classes').toEqual([]);
    const committed: unknown = JSON.parse(
      this.workspace.readReferenceFile(diffCase.differencesFile),
    );
    expect(
      differences,
      `the classed list differs from ${diffCase.differencesFile}; review ${actualDifferencesFile} in the scratch directory`,
    ).toEqual(committed);
    const fixRows = differences.filter(
      (difference) => difference.differenceClass === SurfaceDifferenceClass.fix,
    );
    expect(countByRule(fixRows), 'fix rows remain, by rule').toEqual({});
    expect(
      checklist.filter((row) => !row.holds),
      'structural checklist rows that do not hold',
    ).toEqual([]);
  }
}

/**
 * Counts differences by their rule.
 *
 * @param differences - the differences.
 * @returns the count of each rule id, in sorted order.
 */
function countByRule(differences: readonly IClassifiedSurfaceDifference[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const difference of differences) {
    const ruleId = difference.ruleId ?? 'unclassed';
    counts.set(ruleId, (counts.get(ruleId) ?? 0) + 1);
  }
  return Object.fromEntries([...counts].sort(([left], [right]) => compareOrdinal(left, right)));
}

/**
 * Describes a passing run for its test's note.
 *
 * @param differences - the classed differences.
 * @param checklist - the checklist rows.
 * @returns the note.
 */
function describeOutcome(
  differences: readonly IClassifiedSurfaceDifference[],
  checklist: readonly ISurfaceChecklistRow[],
): string {
  const byClass = Object.values(SurfaceDifferenceClass).map(
    (differenceClass) =>
      `${String(differences.filter((difference) => difference.differenceClass === differenceClass).length)} ${differenceClass}`,
  );
  return `${String(differences.length)} surface differences: ${byClass.join(', ')}. Checklist: ${checklist.map((row) => `${row.item} ${row.holds ? 'holds' : 'fails'}`).join(', ')}.`;
}
