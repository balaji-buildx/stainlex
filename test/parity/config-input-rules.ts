import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'yaml';

import { SurfaceDifferenceClass } from './enums/surface-difference-class.enum.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { IConfigInputMeasurement } from './interfaces/i-config-input-measurement.js';
import type { ISpecComponentSchemas } from './interfaces/i-spec-component-schemas.js';
import type { ITypescriptParityInput } from './interfaces/i-typescript-parity-input.js';
import { surfaceClassificationRules } from './anthropic-0.85.0/surface-classification.js';
import { overlayCustomCode } from './typescript-parity-run.js';
import { repositoryRoot } from './parity-run-support.js';
import { extractWithLayout } from './surface-diff-runner.js';
import {
  classifySurfaceDifferences,
  indexDeclarationsByPath,
  listExportedNames,
} from './surface-classifier.js';
import { diffSurfaces } from './surface-diff.js';
import { findApiMdNamesWithoutComponent } from './surface-runner.js';
import { listUndeclaredComponentCopies } from './undeclared-component-copies.js';

/**
 * The rules of the Anthropic 0.85.0 rationale table that class a difference a config input: what only
 * a real Stainless config could give. Task 640 holds each to 0 rows on a pin that has one.
 */
export const configInputRules = surfaceClassificationRules.filter(
  ({ differenceClass }) => differenceClass === SurfaceDifferenceClass.configInput,
);

/**
 * Finds the directory of a pin's baseline SDK, which must be one whole pinned tree: the surface is
 * read from its `src/index.ts` and its `api.md`, as the pin's SDK repository holds them.
 *
 * @param input - the pin's parity inputs.
 * @returns the tree's absolute path.
 * @throws Error when the baseline is assembled from several trees or only some of a tree's entries.
 */
function requireWholeTreeBaseline(input: ITypescriptParityInput): string {
  const [source] = input.baselineSources;
  if (input.baselineSources.length !== 1 || source === undefined || source.entries.length > 0) {
    throw new Error(`${input.fixtureId}'s baseline is assembled, not one whole pinned tree.`);
  }
  return join(repositoryRoot, source.directory);
}

/**
 * Measures the config-input rules on one real-config pin whose new SDK was written: its check 2
 * surface diff (the new SDK carrying the baseline's custom code, as `adopt` keeps it), classed by
 * each config-input rule alone against the pin's own `api.md` and spec.
 *
 * @param input - the pin's parity inputs.
 * @param headDirectory - the new SDK built from the pin's real config; the baseline's custom code is
 *   laid over it.
 * @param specPath - the pin's pinned spec.
 * @returns the diff's size and each rule's matched rows.
 */
export function measureConfigInputRules(
  input: ITypescriptParityInput,
  headDirectory: string,
  specPath: string,
): IConfigInputMeasurement {
  const baselineDirectory = requireWholeTreeBaseline(input);
  overlayCustomCode(baselineDirectory, headDirectory);
  const reference = extractWithLayout(
    join(baselineDirectory, 'src/index.ts'),
    join(baselineDirectory, 'src'),
  );
  const generated = extractWithLayout(
    join(headDirectory, 'src/index.ts'),
    join(headDirectory, 'src'),
  );
  const differences = diffSurfaces(reference, generated);
  const spec = parse(readFileSync(specPath, 'utf8')) as ISpecComponentSchemas;
  const namesWithoutComponent = findApiMdNamesWithoutComponent(
    readFileSync(join(baselineDirectory, 'api.md'), 'utf8'),
    Object.keys(spec.components?.schemas ?? {}),
  );
  const context = {
    namesWithoutComponent,
    generatedNames: listExportedNames(generated),
    undeclaredComponentCopies: listUndeclaredComponentCopies(differences, namesWithoutComponent),
    declarationsByPath: {
      reference: indexDeclarationsByPath(reference),
      generated: indexDeclarationsByPath(generated),
    },
  };
  const matchedRowsByRule = new Map<string, readonly IClassifiedSurfaceDifference[]>(
    configInputRules.map((rule) => [
      rule.id,
      classifySurfaceDifferences(differences, [rule], context).filter(
        ({ ruleId }) => ruleId !== null,
      ),
    ]),
  );
  return { differenceCount: differences.length, matchedRowsByRule };
}
