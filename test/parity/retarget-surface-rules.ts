import type { ISurfaceClassificationRule } from './interfaces/i-surface-classification-rule.js';
import type { ISurfaceRuleAlternative } from './interfaces/i-surface-rule-alternative.js';
import type { ISurfaceTextRewrite } from './interfaces/i-surface-text-rewrite.js';

/** The client namespace the rationale table of `@anthropic-ai/sdk` 0.85.0 writes its patterns for. */
const anthropicClientNamespace = 'Anthropic';

/**
 * Reads a pattern for another client namespace: every `Anthropic` in its source becomes the
 * namespace, so `BaseAnthropic` becomes `BaseHypeman`.
 *
 * @param pattern - the pattern, written for `Anthropic`.
 * @param clientNamespace - the SDK's client namespace.
 * @returns the pattern for that namespace; the same pattern text when it is `Anthropic`.
 */
function retargetPattern(pattern: RegExp, clientNamespace: string): RegExp {
  return new RegExp(
    pattern.source.replaceAll(anthropicClientNamespace, clientNamespace),
    pattern.flags,
  );
}

/**
 * Retargets a rewrite list's patterns.
 *
 * @param rewrites - the rewrites, or none.
 * @param clientNamespace - the SDK's client namespace.
 * @returns the rewrites with retargeted patterns.
 */
function retargetRewrites(
  rewrites: readonly ISurfaceTextRewrite[] | undefined,
  clientNamespace: string,
): ISurfaceTextRewrite[] | undefined {
  return rewrites?.map(({ pattern, replacement }) => ({
    pattern: retargetPattern(pattern, clientNamespace),
    replacement,
  }));
}

/**
 * Retargets one alternative of a rule.
 *
 * @param alternative - the alternative.
 * @param clientNamespace - the SDK's client namespace.
 * @returns the alternative with its patterns retargeted.
 */
function retargetAlternative(
  alternative: ISurfaceRuleAlternative,
  clientNamespace: string,
): ISurfaceRuleAlternative {
  const { symbolPattern, causeRewrites } = alternative;
  return {
    ...alternative,
    ...(symbolPattern === undefined
      ? {}
      : { symbolPattern: retargetPattern(symbolPattern, clientNamespace) }),
    ...(causeRewrites === undefined
      ? {}
      : { causeRewrites: retargetRewrites(causeRewrites, clientNamespace) }),
  };
}

/**
 * Reads a rationale table written for the Anthropic client for another SDK's client namespace, so
 * the rules that name `Anthropic.*` symbols can match `Hypeman.*` symbols (task 640). Only the
 * namespace changes: the table's other names (`Messages`, `ContentBlock`, `Beta`) stay, and with
 * `Anthropic` itself the result is equal to the table, so Anthropic's classification is unchanged.
 *
 * @param rules - the rationale table, written for `Anthropic`.
 * @param clientNamespace - the SDK's client namespace, for example `Hypeman`.
 * @returns the table with each symbol, module, value and rewrite pattern retargeted.
 */
export function retargetClientNamespace(
  rules: readonly ISurfaceClassificationRule[],
  clientNamespace: string,
): ISurfaceClassificationRule[] {
  return rules.map((rule) => {
    const { symbolPattern, modulePattern, valuePattern, generatedValuePattern } = rule;
    return {
      ...rule,
      ...(symbolPattern === undefined
        ? {}
        : { symbolPattern: retargetPattern(symbolPattern, clientNamespace) }),
      ...(modulePattern === undefined
        ? {}
        : { modulePattern: retargetPattern(modulePattern, clientNamespace) }),
      ...(valuePattern === undefined
        ? {}
        : { valuePattern: retargetPattern(valuePattern, clientNamespace) }),
      ...(generatedValuePattern === undefined
        ? {}
        : { generatedValuePattern: retargetPattern(generatedValuePattern, clientNamespace) }),
      ...(rule.causeRewrites === undefined
        ? {}
        : { causeRewrites: retargetRewrites(rule.causeRewrites, clientNamespace) }),
      ...(rule.alternatives === undefined
        ? {}
        : {
            alternatives: rule.alternatives.map((alternative) =>
              retargetAlternative(alternative, clientNamespace),
            ),
          }),
    };
  });
}
