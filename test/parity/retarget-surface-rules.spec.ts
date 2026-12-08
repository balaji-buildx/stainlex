import { describe, expect, it } from 'vitest';

import { surfaceClassificationRules } from './anthropic-0.85.0/surface-classification.js';
import type { ISurfaceClassificationRule } from './interfaces/i-surface-classification-rule.js';
import { retargetClientNamespace } from './retarget-surface-rules.js';

/**
 * Lists every pattern source a table holds, in table order: the rule's own patterns, its rewrites',
 * and each alternative's.
 *
 * @param rules - the table.
 * @returns the sources.
 */
function listPatternSources(rules: readonly ISurfaceClassificationRule[]): string[] {
  return rules.flatMap((rule) =>
    [
      rule.symbolPattern,
      rule.modulePattern,
      rule.valuePattern,
      rule.generatedValuePattern,
      ...(rule.causeRewrites ?? []).map(({ pattern }) => pattern),
      ...(rule.alternatives ?? []).flatMap((alternative) => [
        alternative.symbolPattern,
        ...(alternative.causeRewrites ?? []).map(({ pattern }) => pattern),
      ]),
    ].flatMap((pattern) => (pattern === undefined ? [] : [pattern.source])),
  );
}

/**
 * The rationale table read for another client namespace (task 640): Anthropic's own classification
 * must not move, and another namespace must differ from it in the namespace alone.
 */
describe('retargetClientNamespace', () => {
  it('gives the Anthropic table back unchanged for Anthropic', () => {
    expect(retargetClientNamespace(surfaceClassificationRules, 'Anthropic')).toEqual(
      surfaceClassificationRules,
    );
  });

  it('changes only the namespace for Hypeman, in every pattern', () => {
    const retargeted = retargetClientNamespace(surfaceClassificationRules, 'Hypeman');

    const sources = listPatternSources(retargeted);

    expect(sources.some((source) => source.includes('Anthropic'))).toBe(false);
    expect(sources.some((source) => source.includes('BaseHypeman'))).toBe(true);
    expect(sources.map((source) => source.replaceAll('Hypeman', 'Anthropic'))).toEqual(
      listPatternSources(surfaceClassificationRules),
    );
  });
});
