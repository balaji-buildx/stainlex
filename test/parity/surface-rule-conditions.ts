import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { ISurfaceDeclarationIndex } from './interfaces/i-surface-declaration-index.js';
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
 * Removes a namespace segment from a symbol or a type text: `Anthropic.Beta.X` becomes `Anthropic.X`.
 *
 * @param text - the symbol or text, or `null`.
 * @param segment - the segment (`Beta`).
 * @returns the text without the segment, or `null`.
 */
function removeSegment(text: string | null, segment: string): string | null {
  return text?.replaceAll(`.${segment}.`, '.') ?? null;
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
  const twinSymbol = removeSegment(difference.symbol, segment) ?? difference.symbol;
  const twin = classedRows.get(toRowKey(twinSymbol, difference.aspect));
  return (
    twinSymbol !== difference.symbol &&
    twin?.ruleId === ruleId &&
    twin.reference === removeSegment(difference.reference, segment) &&
    twin.generated === removeSegment(difference.generated, segment)
  );
}

/**
 * Says whether a member row is classed like the same member of a type the reference reuses in
 * place of the row's container (ruling ON-32): with the segment removed, the container is what a
 * reuse rule's row reads on the generated side, that row's reference reads the reused type, and
 * the reused type's member of the same name is a row the given rule classes, with the same values
 * once the segment is removed from this row's. A row whose container holds no such segment has no
 * reuse twin.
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
  const [container = '', member] = difference.symbol.split('#');
  const twinContainer = removeSegment(container, reuse.segment);
  const reusingRow =
    twinContainer === container
      ? undefined
      : [...classedRows.values()].find(
          (row) =>
            row.ruleId === reuse.reuseRuleId &&
            row.aspect === SurfaceDifferenceAspect.memberType &&
            row.generated === twinContainer,
        );
  const counterpart =
    reusingRow?.reference === null || reusingRow === undefined || member === undefined
      ? undefined
      : classedRows.get(toRowKey(`${reusingRow.reference}#${member}`, difference.aspect));
  return (
    counterpart?.ruleId === ruleId &&
    counterpart.reference === removeSegment(difference.reference, reuse.segment) &&
    counterpart.generated === removeSegment(difference.generated, reuse.segment)
  );
}

/** A type name, maybe qualified by its namespace path (`Anthropic.Beta.Messages.BatchDeleteResponse`). */
const qualifiedNamePattern = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;

/**
 * Says whether a qualifier is a row's own namespace or one of its ancestors, the client namespace
 * left out: `Anthropic.Beta` and `Anthropic.Beta.Messages` for `Anthropic.Beta.Messages#create`
 * and for the resource method `beta.messages.create`, whose path is read case-insensitively.
 *
 * @param qualifier - the qualified name's path without the name.
 * @param symbol - the row's symbol.
 * @returns `true` when the qualifier is in the row's scope.
 */
function isInRowScope(qualifier: string, symbol: string): boolean {
  const isExportPath = /^[A-Z]/.test(symbol);
  const scopePath = isExportPath
    ? (symbol.split('#')[0] ?? symbol).split('.').slice(1)
    : symbol.split('.');
  const toKey = (segment: string): string => (isExportPath ? segment : segment.toLowerCase());
  return qualifier
    .split('.')
    .slice(1)
    .every(
      (segment, index) =>
        scopePath[index] !== undefined && toKey(segment) === toKey(scopePath[index] ?? ''),
    );
}

/**
 * Lists the namespaces a bare name is looked up in from a row, nearest first: the row's own
 * namespace, then each ancestor up to the client namespace (`Anthropic.Beta.Messages`,
 * `Anthropic.Beta`, `Anthropic` for `Anthropic.Beta.Messages#create` and `beta.messages.create`).
 *
 * @param clientNamespace - the client namespace, the qualifier's first segment.
 * @param symbol - the row's symbol.
 * @returns the namespaces, lower-cased.
 */
function listScopeNamespaces(clientNamespace: string, symbol: string): string[] {
  const isExportPath = /^[A-Z]/.test(symbol);
  const scopePath = isExportPath
    ? (symbol.split('#')[0] ?? symbol).split('.').slice(1)
    : symbol.split('.');
  return scopePath
    .map((_segment, index) => [clientNamespace, ...scopePath.slice(0, scopePath.length - index)])
    .concat([[clientNamespace]])
    .map((segments) => segments.join('.').toLowerCase());
}

/**
 * Says whether a qualified name is the declaration a bare name reads from the row: the nearest
 * namespace of the row's scope that exports the name exports this same declaration, so no nearer
 * namespace's own declaration of the name shadows it (review R1).
 *
 * @param qualifiedName - the qualified name.
 * @param symbol - the row's symbol.
 * @param declarations - the side's export paths, lower-cased, and the declarations they reach.
 * @returns `true` when the bare name reads this declaration.
 */
function isNearestDeclaration(
  qualifiedName: string,
  symbol: string,
  declarations: ReadonlyMap<string, string>,
): boolean {
  const [clientNamespace = ''] = qualifiedName.split('.');
  const bareName = qualifiedName.slice(qualifiedName.lastIndexOf('.') + 1).toLowerCase();
  const nearest = listScopeNamespaces(clientNamespace, symbol)
    .map((namespace) => declarations.get(`${namespace}.${bareName}`))
    .find((declaration) => declaration !== undefined);
  return nearest !== undefined && nearest === declarations.get(qualifiedName.toLowerCase());
}

/**
 * Reads each qualified name of a text bare where it is the same declaration as the other side's
 * bare name: the other text reads the name bare, the qualifier is in the row's scope, and the
 * name is the declaration the bare name reads there, not one a nearer namespace shadows.
 *
 * @param text - one side's text.
 * @param otherText - the other side's text.
 * @param symbol - the row's symbol.
 * @param declarations - the side's export paths, lower-cased, and the declarations they reach.
 * @returns the text, those names read bare.
 */
function readPathsInScope(
  text: string,
  otherText: string,
  symbol: string,
  declarations: ReadonlyMap<string, string>,
): string {
  const otherBareNames = new Set(
    [...otherText.matchAll(qualifiedNamePattern)]
      .map(([name]) => name)
      .filter((name) => !name.includes('.')),
  );
  return text.replace(qualifiedNamePattern, (name) => {
    const lastDot = name.lastIndexOf('.');
    const bareName = name.slice(lastDot + 1);
    const isSameDeclaration =
      lastDot > 0 &&
      otherBareNames.has(bareName) &&
      isInRowScope(name.slice(0, lastDot), symbol) &&
      isNearestDeclaration(name, symbol, declarations);
    return isSameDeclaration ? bareName : name;
  });
}

/**
 * Says whether a difference is wholly its cause with path reading scoped (review I2): both sides
 * have a value, and once the cause's rewrites are applied, the two are equal with each qualified
 * name read bare only where it is the same declaration as the other side's bare name.
 *
 * @param difference - the difference.
 * @param rewrites - the rewrites that remove the cause's other parts.
 * @param declarationsByPath - each SDK's export paths and the declarations they reach.
 * @returns `true` when nothing but the cause differs.
 */
export function isSameOnceRewrittenInScope(
  difference: ISurfaceDifference,
  rewrites: readonly ISurfaceTextRewrite[],
  declarationsByPath: ISurfaceDeclarationIndex,
): boolean {
  if (difference.reference === null || difference.generated === null) {
    return false;
  }
  const reference = rewrite(difference.reference, rewrites);
  const generated = rewrite(difference.generated, rewrites);
  return (
    readPathsInScope(reference, generated, difference.symbol, declarationsByPath.reference) ===
    readPathsInScope(generated, reference, difference.symbol, declarationsByPath.generated)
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
