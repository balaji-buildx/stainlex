import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import type { ISurfaceReusedTypeTwin } from './interfaces/i-surface-reused-type-twin.js';
import type { ISurfaceTextRewrite } from './interfaces/i-surface-text-rewrite.js';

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
 * Keys a row by its symbol and aspect, which together name one row of a diff.
 *
 * @param symbol - the row's symbol.
 * @param aspect - the row's aspect.
 * @returns the key.
 */
export function toRowKey(symbol: string, aspect: string): string {
  return `${symbol}\n${aspect}`;
}

/**
 * Says whether a row is classed like its twin: the same symbol with a namespace segment removed
 * (`Anthropic.Beta.X` and `Anthropic.X`) is a row of the same aspect that the given rule classes,
 * and the two rows' values are equal once the segment is removed from this row's.
 *
 * @param difference - the row.
 * @param segment - the namespace segment whose removal gives the twin (`Beta`).
 * @param ruleId - the rule the twin must be classed by.
 * @param classedRows - the run's rows as classed without twin conditions, by {@link toRowKey}.
 * @returns `true` when the twin carries the same difference under the same rule.
 */
export function isClassedLikeTwin(
  difference: ISurfaceDifference,
  segment: string,
  ruleId: string,
  classedRows: ReadonlyMap<string, IClassifiedSurfaceDifference>,
): boolean {
  const removeSegment = (text: string | null): string | null =>
    text?.replaceAll(`.${segment}.`, '.') ?? null;
  const twinSymbol = removeSegment(difference.symbol) ?? difference.symbol;
  const twin = classedRows.get(toRowKey(twinSymbol, difference.aspect));
  return (
    twinSymbol !== difference.symbol &&
    twin?.ruleId === ruleId &&
    twin.reference === removeSegment(difference.reference) &&
    twin.generated === removeSegment(difference.generated)
  );
}

/**
 * Says whether a member row is classed like the same member of a type the reference reuses in
 * place of the row's container (ruling ON-32): with the segment removed, the container is what a
 * reuse rule's row reads on the generated side, that row's reference reads the reused type, and
 * the reused type's member of the same name is a row the given rule classes, with the same values
 * once the segment is removed from this row's.
 *
 * @param difference - the member row.
 * @param reuse - the reuse rule and the segment to remove.
 * @param ruleId - the rule the reused type's member must be classed by.
 * @param classedRows - the run's rows as classed without twin conditions, by {@link toRowKey}.
 * @returns `true` when the reused type's member carries the same difference under the same rule.
 */
export function isClassedLikeReusedTypeMember(
  difference: ISurfaceDifference,
  reuse: ISurfaceReusedTypeTwin,
  ruleId: string,
  classedRows: ReadonlyMap<string, IClassifiedSurfaceDifference>,
): boolean {
  const removeSegment = (text: string | null): string | null =>
    text?.replaceAll(`.${reuse.segment}.`, '.') ?? null;
  const [container = '', member] = difference.symbol.split('#');
  const reusingRow = [...classedRows.values()].find(
    (row) =>
      row.ruleId === reuse.reuseRuleId &&
      row.aspect === SurfaceDifferenceAspect.memberType &&
      row.generated === removeSegment(container),
  );
  const counterpart =
    reusingRow?.reference === null || reusingRow === undefined || member === undefined
      ? undefined
      : classedRows.get(toRowKey(`${reusingRow.reference}#${member}`, difference.aspect));
  return (
    counterpart?.ruleId === ruleId &&
    counterpart.reference === removeSegment(difference.reference) &&
    counterpart.generated === removeSegment(difference.generated)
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
