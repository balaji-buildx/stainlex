import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';

import { expect } from 'vitest';

import { compareOrdinal, extractSurface, type ISdkSurface } from '@stainlex/surface';

import { SurfaceCheck } from './enums/surface-check.enum.js';
import { SurfaceDifferenceClass } from './enums/surface-difference-class.enum.js';
import { SurfaceFixRowsRemainException } from './exceptions/surface-fix-rows-remain.exception.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { IRuleCounts } from './interfaces/i-rule-counts.js';
import type { ISurfaceDiffCase } from './interfaces/i-surface-diff-case.js';
import type { ISurfaceDiffOutcome } from './interfaces/i-surface-diff-outcome.js';
import type { ParityWorkspace } from './parity-workspace.js';
import { checkStructuralChecklist } from './surface-checklist.ts';
import {
  classifySurfaceDifferences,
  indexDeclarationsByPath,
  listExportedNames,
} from './surface-classifier.ts';
import { diffSurfaces } from './surface-diff.ts';
import type { SurfaceRunner } from './surface-runner.js';
import { listUndeclaredComponentCopies } from './undeclared-component-copies.ts';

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
export function extractWithLayout(entryPath: string, sourceDirectory: string): ISdkSurface {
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
 * Counts differences by their rule.
 *
 * @param differences - the differences.
 * @returns the count of each rule id, in sorted order; an unclassed row counts as `unclassed`.
 */
function countByRule(differences: readonly IClassifiedSurfaceDifference[]): IRuleCounts {
  const counts = new Map<string, number>();
  for (const difference of differences) {
    const ruleId = difference.ruleId ?? 'unclassed';
    counts.set(ruleId, (counts.get(ruleId) ?? 0) + 1);
  }
  return Object.fromEntries([...counts].sort(([left], [right]) => compareOrdinal(left, right)));
}

/**
 * Describes a measurement for its test's note.
 *
 * @param outcome - the classed differences and the checklist.
 * @returns the note.
 */
function describeOutcome(outcome: ISurfaceDiffOutcome): string {
  const { differences, checklist } = outcome;
  const byClass = Object.values(SurfaceDifferenceClass).map(
    (differenceClass) =>
      `${String(differences.filter((difference) => difference.differenceClass === differenceClass).length)} ${differenceClass}`,
  );
  const rows = checklist.map((row) => `${row.item} ${row.holds ? 'holds' : 'fails'}`);
  return `${String(differences.length)} surface differences: ${byClass.join(', ')}. Checklist: ${rows.join(', ')}.`;
}

/**
 * Checks the parity condition (`SurfaceCheck.publicSurfaceParity`): no *fix* or unclassed row
 * remains, and every checklist row holds.
 *
 * @param outcome - the classed differences and the checklist.
 * @throws SurfaceFixRowsRemainException when it does not hold.
 */
function assertParity(outcome: ISurfaceDiffOutcome): void {
  const remaining = outcome.differences.filter(
    (difference) =>
      difference.differenceClass === SurfaceDifferenceClass.fix ||
      difference.differenceClass === null,
  );
  const failingRows = outcome.checklist.filter((row) => !row.holds).map((row) => row.item);
  if (remaining.length > 0 || failingRows.length > 0) {
    throw new SurfaceFixRowsRemainException(countByRule(remaining), failingRows);
  }
}

/**
 * Runs output parity check 2 (see {@link ISurfaceDiffCase}). Both of its cases read one
 * measurement, taken once per config.
 */
export class SurfaceDiffRunner {
  /** Each measurement started, by config file name. */
  private readonly outcomes = new Map<string, Promise<ISurfaceDiffOutcome>>();

  /**
   * @param workspace - builds the generated SDK and reads the committed list.
   * @param surfaceRunner - gives the `api.md` names no spec component names.
   */
  constructor(
    private readonly workspace: ParityWorkspace,
    private readonly surfaceRunner: SurfaceRunner,
  ) {}

  /**
   * Runs one surface diff case: the classed-list case or the parity case.
   *
   * @param diffCase - the case.
   * @returns a line counting the differences by class, and the checklist rows that hold.
   * @throws an assertion error when a difference is unclassed or the list differs from the
   *   committed one (the classed-list case); SurfaceFixRowsRemainException when a *fix* row remains
   *   or a checklist row does not hold (the parity case); or an error when the build failed.
   */
  async run(diffCase: ISurfaceDiffCase): Promise<string> {
    const outcome = await this.measure(diffCase);
    if (diffCase.check === SurfaceCheck.publicSurfaceDiff) {
      this.assertClassedList(diffCase, outcome.differences);
    } else {
      assertParity(outcome);
    }
    return describeOutcome(outcome);
  }

  /**
   * Gives the case's measurement, taking it on the first call for its config.
   *
   * @param diffCase - the case.
   * @returns the classed differences and the checklist.
   */
  private measure(diffCase: ISurfaceDiffCase): Promise<ISurfaceDiffOutcome> {
    const started = this.outcomes.get(diffCase.config);
    if (started !== undefined) {
      return started;
    }
    const outcome = this.takeMeasurement(diffCase);
    this.outcomes.set(diffCase.config, outcome);
    return outcome;
  }

  /**
   * Builds the generated SDK, extracts both surfaces, diffs and classes them, and checks the
   * checklist. The classed list and the checklist are written to the scratch directory, so a failing
   * run can be reviewed and its list committed.
   *
   * @param diffCase - the case.
   * @returns the classed differences and the checklist.
   * @throws Error when the build failed.
   */
  private async takeMeasurement(diffCase: ISurfaceDiffCase): Promise<ISurfaceDiffOutcome> {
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
    const unclassed = diffSurfaces(reference, generated);
    const namesWithoutComponent = this.surfaceRunner.listApiMdNamesWithoutComponent();
    const differences = classifySurfaceDifferences(unclassed, diffCase.rules, {
      namesWithoutComponent,
      generatedNames: listExportedNames(generated),
      undeclaredComponentCopies: listUndeclaredComponentCopies(unclassed, namesWithoutComponent),
      declarationsByPath: {
        reference: indexDeclarationsByPath(reference),
        generated: indexDeclarationsByPath(generated),
      },
    });
    const checklist = checkStructuralChecklist(reference, generated, differences);
    this.workspace.writeScratchFile(actualDifferencesFile, formatDifferences(differences));
    this.workspace.writeScratchFile(checklistFile, `${JSON.stringify(checklist, null, 2)}\n`);
    return { differences, checklist };
  }

  /**
   * Checks the classed-list condition (`SurfaceCheck.publicSurfaceDiff`): every difference is
   * classed, and the list equals the committed one.
   *
   * @param diffCase - the case.
   * @param differences - the classed differences.
   */
  private assertClassedList(
    diffCase: ISurfaceDiffCase,
    differences: readonly IClassifiedSurfaceDifference[],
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
  }
}
