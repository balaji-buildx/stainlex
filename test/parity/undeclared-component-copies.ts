import { compareOrdinal, SurfaceDeclarationKind } from '@stainlex/surface';

import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import type { IUndeclaredComponentCopies } from './interfaces/i-undeclared-component-copies.js';

/** What a name the alignment pairs across the two sides becomes in either text. */
const pairedName = '§';

/**
 * What a config-only union alias of the reference (`BetaToolUnion`, a reference-only type alias)
 * becomes: the one name a whole generated union may stand for (review R2).
 */
const pairedAliasName = '¤';

/** A type name, maybe qualified by its namespace path (`Anthropic.Beta.MessageCreateParams.Message`). */
const typeNamePattern = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;

/**
 * A union of two or more named types or paired names, compared as a set of members. A keyword member
 * (`string`, `null`) is lower-case, so it never joins one.
 */
const namedUnionPattern = /(?:§|[A-Z][\w$]*)(?: \| (?:§|[A-Z][\w$]*))+/g;

/**
 * Gives a type name's last segment: `Anthropic.Beta.BetaTool` gives `BetaTool`.
 *
 * @param name - the name, maybe qualified.
 * @returns its last segment.
 */
function readLastSegment(name: string): string {
  return name.split('.').at(-1) ?? name;
}

/**
 * Writes a type text with each paired name as {@link pairedName} and every other name by its last
 * segment (each side reads a shared name by its own path), and lists each named union's members in
 * ordinal order, so two sides that list the same members in another order compare equal.
 *
 * @param text - one side's type text.
 * @param toName - what a name becomes: the paired name, or its last segment.
 * @returns the text the two sides are compared by.
 */
function toPairedText(text: string, toName: (name: string) => string): string {
  return text
    .replace(typeNamePattern, toName)
    .replace(namedUnionPattern, (union) => union.split(' | ').sort(compareOrdinal).join(' | '));
}

/**
 * Writes each named union of a paired text that holds a paired name as one paired alias name: the
 * real config may name such a union once (`ToolUnion`), where the derived config's SDK lists its
 * members inline. It is compared only with the other side as written, so the other side must read
 * a config-only union alias at that place, never a config-only interface (review R2).
 *
 * @param pairedText - a text from {@link toPairedText}.
 * @returns the text with each such union collapsed.
 */
function collapsePairedUnions(pairedText: string): string {
  return pairedText.replace(namedUnionPattern, (union) =>
    union.split(' | ').includes(pairedName) ? pairedAliasName : union,
  );
}

/**
 * Gives the paired name a config-only reference name becomes: the alias name for a reference-only
 * type alias, which a whole generated union may stand for, else the paired name.
 *
 * @param name - the config-only name.
 * @param aliasNames - the names of the reference-only type aliases.
 * @returns {@link pairedAliasName} or {@link pairedName}.
 */
function toPairedReferenceName(name: string, aliasNames: ReadonlySet<string>): string {
  return aliasNames.has(name) ? pairedAliasName : pairedName;
}

/**
 * Lists the copies a holder member's generated text names, when the two texts differ by them
 * alone: the generated side names an inline copy (a generated-only export) wherever the reference
 * names a type only the real config declares, an `api.md` name no spec component names. A copy named
 * as such a type that the reference also reads pairs with that name. Every other member must match one for one, in
 * any order; only a union the reference names once as a config-only type may stand for the whole
 * generated union (review I1).
 *
 * @param holder - a member row with both sides.
 * @param copyPaths - the generated-only export paths.
 * @param namesWithoutComponent - the reference's `api.md` names that no spec component names.
 * @param aliasNames - the names of the reference-only type aliases among them.
 * @returns the copies' export paths, or none when anything else differs.
 */
function listHeldCopies(
  holder: ISurfaceDifference,
  copyPaths: ReadonlySet<string>,
  namesWithoutComponent: ReadonlySet<string>,
  aliasNames: ReadonlySet<string>,
): string[] {
  const { reference, generated } = holder;
  if (reference === null || generated === null) {
    return [];
  }
  const generatedNames = [...generated.matchAll(typeNamePattern)].map(([name]) => name);
  const copies = generatedNames.filter((name) => copyPaths.has(name));
  const generatedLastNames = new Set(generatedNames.map(readLastSegment));
  const referenceLastNames = new Set(
    [...reference.matchAll(typeNamePattern)].map(([name]) => readLastSegment(name)),
  );
  const isConfigOnly = (name: string): boolean => namesWithoutComponent.has(readLastSegment(name));
  const toGeneratedName = (name: string): string =>
    copyPaths.has(name) && !(isConfigOnly(name) && referenceLastNames.has(readLastSegment(name)))
      ? pairedName
      : readLastSegment(name);
  const toReferenceName = (name: string): string =>
    isConfigOnly(name) && !generatedLastNames.has(readLastSegment(name))
      ? toPairedReferenceName(readLastSegment(name), aliasNames)
      : readLastSegment(name);
  const generatedText = toPairedText(generated, toGeneratedName);
  const referenceText = toPairedText(reference, toReferenceName);
  const isAligned =
    generatedText === referenceText || collapsePairedUnions(generatedText) === referenceText;
  return copies.length > 0 && isAligned ? copies : [];
}

/**
 * Finds the generated SDK's inline copies of the components the derived config declares no model
 * for (ruling OM-11), by their cause rather than by path: a member both sides have (`#messages`)
 * whose generated type names generated-only exports exactly where the reference names types only
 * the real config declares. Each such export is a copy root, and the member is its holder.
 *
 * @param differences - the diff's rows.
 * @param namesWithoutComponent - the reference's `api.md` names that no spec component names.
 * @returns the copy roots and their holders.
 */
export function listUndeclaredComponentCopies(
  differences: readonly ISurfaceDifference[],
  namesWithoutComponent: ReadonlySet<string>,
): IUndeclaredComponentCopies {
  const copyPaths = new Set(
    differences
      .filter(
        ({ aspect, reference, generated }) =>
          aspect === SurfaceDifferenceAspect.export && reference === null && generated !== null,
      )
      .map(({ symbol }) => symbol),
  );
  const aliasNames = new Set(
    differences
      .filter(
        ({ aspect, reference, generated }) =>
          aspect === SurfaceDifferenceAspect.export &&
          generated === null &&
          reference === SurfaceDeclarationKind.typeAlias,
      )
      .map(({ symbol }) => readLastSegment(symbol)),
  );
  const heldCopies = differences
    .filter(({ aspect }) => aspect === SurfaceDifferenceAspect.memberType)
    .map((holder) => ({
      holder,
      copies: listHeldCopies(holder, copyPaths, namesWithoutComponent, aliasNames),
    }))
    .filter(({ copies }) => copies.length > 0);
  return {
    roots: new Set(heldCopies.flatMap(({ copies }) => copies)),
    holders: new Set(heldCopies.map(({ holder }) => holder.symbol)),
  };
}

/**
 * Says whether a row is an undeclared-component copy: a generated-only export that is a copy root
 * or a type nested in one.
 *
 * @param difference - the row.
 * @param copies - the copy roots.
 * @returns `true` for such a row.
 */
export function isUndeclaredComponentCopy(
  difference: ISurfaceDifference,
  copies: IUndeclaredComponentCopies,
): boolean {
  const { symbol, reference, generated } = difference;
  return (
    difference.aspect === SurfaceDifferenceAspect.export &&
    reference === null &&
    generated !== null &&
    [...copies.roots].some((root) => symbol === root || symbol.startsWith(`${root}.`))
  );
}

/**
 * Says whether a row is an undeclared-component holder: a member whose two texts differ by copies
 * alone, or a type that gains a namespace because a copy root is declared directly under it.
 *
 * @param difference - the row.
 * @param copies - the copy roots and holders.
 * @returns `true` for such a row.
 */
export function isUndeclaredComponentHolder(
  difference: ISurfaceDifference,
  copies: IUndeclaredComponentCopies,
): boolean {
  const { symbol, aspect } = difference;
  if (aspect === SurfaceDifferenceAspect.memberType) {
    return copies.holders.has(symbol);
  }
  return (
    aspect === SurfaceDifferenceAspect.kinds &&
    [...copies.roots].some((root) => root.slice(0, root.lastIndexOf('.')) === symbol)
  );
}
