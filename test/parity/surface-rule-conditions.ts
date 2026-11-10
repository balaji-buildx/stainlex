import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import type { ISurfaceClassificationContext } from './interfaces/i-surface-classification-context.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import type { ISurfaceTextRewrite } from './interfaces/i-surface-text-rewrite.js';

/** A `…Params` or `…Response` name inside a path, which the D38 name scope numbers (OM-12). */
const numberableName = /([A-Z]\w+?(?:Params|Response))(?=NonStreaming\b|Streaming\b|\.|$)/g;

/** The brackets that open a nested type, inside which a `|` is not a top-level union bar. */
const openingBrackets = new Set(['<', '(', '[', '{']);

/** The brackets that close one. */
const closingBrackets = new Set(['>', ')', ']', '}']);

/**
 * Applies rewrites to a type text, in order.
 *
 * @param text - the text.
 * @param rewrites - the rewrites.
 * @returns the rewritten text.
 */
function rewrite(text: string, rewrites: readonly ISurfaceTextRewrite[]): string {
  return rewrites.reduce(
    (current, { pattern, replacement }) => current.replace(pattern, replacement),
    text,
  );
}

/**
 * Says whether a difference is wholly its cause: both sides have a value, and they are equal once
 * the cause's rewrites have been applied to both. A side the cause does not explain (a dropped
 * argument, a new type) leaves them unequal.
 *
 * @param difference - the difference.
 * @param rewrites - the rewrites that remove what the cause changes.
 * @returns `true` when nothing but the cause differs.
 */
export function isSameOnceRewritten(
  difference: ISurfaceDifference,
  rewrites: readonly ISurfaceTextRewrite[],
): boolean {
  const { reference, generated } = difference;
  return (
    reference !== null &&
    generated !== null &&
    rewrite(reference, rewrites) === rewrite(generated, rewrites)
  );
}

/**
 * Says whether the generated SDK exports a symbol's numbered twin: its path with each `…Params` or
 * `…Response` name numbered `2`, as D38's SDK-wide name set writes a second Beta copy.
 *
 * @param difference - a reference-side difference.
 * @param context - the generated export paths.
 * @returns `true` when the twin is exported.
 */
export function hasNumberedTwin(
  difference: ISurfaceDifference,
  context: ISurfaceClassificationContext,
): boolean {
  const path = difference.symbol.split('#')[0] ?? difference.symbol;
  const twin = path.replace(numberableName, '$12');
  return twin !== path && context.generatedPaths.has(twin);
}

/**
 * Counts a type text's top-level union members: one more than the `|` bars outside any bracket
 * (the `>` of an arrow `=>` is not one).
 *
 * @param text - the type text.
 * @returns the member count; 1 for a type that is not a union.
 */
export function countUnionMembers(text: string): number {
  let depth = 0;
  let members = 1;
  let previous = '';
  for (const character of text) {
    // The `>` of an arrow (`=>`) closes nothing.
    const isArrow = character === '>' && previous === '=';
    if (openingBrackets.has(character)) {
      depth += 1;
    } else if (closingBrackets.has(character) && !isArrow) {
      depth -= 1;
    } else if (character === '|' && depth === 0) {
      members += 1;
    }
    previous = character;
  }
  return members;
}

/**
 * Says whether a `type` row's two sides list as many top-level union members, so a holder whose
 * union lost or gained a variant is not explained by a renaming cause. Any other row holds: a member
 * may name a union the reference declares under an `api.md` alias (`BetaError`), which is one name.
 *
 * @param difference - the difference.
 * @returns `true` when the counts match, or for any other aspect.
 */
export function hasEqualVariantCount(difference: ISurfaceDifference): boolean {
  const { aspect, reference, generated } = difference;
  if (aspect !== SurfaceDifferenceAspect.type) {
    return true;
  }
  return (
    reference !== null &&
    generated !== null &&
    countUnionMembers(reference) === countUnionMembers(generated)
  );
}
