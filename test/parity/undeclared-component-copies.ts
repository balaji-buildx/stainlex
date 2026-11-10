import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import type { IUndeclaredComponentCopies } from './interfaces/i-undeclared-component-copies.js';

/** What a name the alignment pairs across the two sides becomes in either text. */
const pairedName = '§';

/** A type name, maybe qualified by its namespace path (`Anthropic.Beta.MessageCreateParams.Message`). */
const typeNamePattern = /[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g;

/**
 * A union of two or more named types or paired names. A keyword member (`string`, `null`) is
 * lower-case, so it never joins one.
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
 * Writes a type text with each paired name as {@link pairedName}, every other name by its last
 * segment (each side reads a shared name by its own path), and each named union that holds a paired
 * name as one paired name: the real config names such a union once (`ToolUnion`), where the
 * derived config's SDK lists its members inline.
 *
 * @param text - one side's type text.
 * @param isPaired - whether a name is paired.
 * @returns the text the two sides are compared by.
 */
function toPairedText(text: string, isPaired: (name: string) => boolean): string {
  return text
    .replace(typeNamePattern, (name) => (isPaired(name) ? pairedName : readLastSegment(name)))
    .replace(namedUnionPattern, (union) => (union.includes(pairedName) ? pairedName : union));
}

/**
 * Lists the copies a holder member's generated text names, when the two texts differ by them
 * alone: the generated side names an inline copy (a generated-only export) wherever the reference
 * names a type only the real config declares, an `api.md` name no spec component names.
 *
 * @param holder - a member row with both sides.
 * @param copyPaths - the generated-only export paths.
 * @param namesWithoutComponent - the reference's `api.md` names that no spec component names.
 * @returns the copies' export paths, or none when anything else differs.
 */
function listHeldCopies(
  holder: ISurfaceDifference,
  copyPaths: ReadonlySet<string>,
  namesWithoutComponent: ReadonlySet<string>,
): string[] {
  const { reference, generated } = holder;
  if (reference === null || generated === null) {
    return [];
  }
  const generatedNames = [...generated.matchAll(typeNamePattern)].map(([name]) => name);
  const copies = generatedNames.filter((name) => copyPaths.has(name));
  const sharedNames = new Set(generatedNames.map(readLastSegment));
  const isConfigOnly = (name: string): boolean =>
    namesWithoutComponent.has(readLastSegment(name)) && !sharedNames.has(readLastSegment(name));
  const isAligned =
    toPairedText(generated, (name) => copyPaths.has(name)) ===
    toPairedText(reference, isConfigOnly);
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
  const heldCopies = differences
    .filter(({ aspect }) => aspect === SurfaceDifferenceAspect.memberType)
    .map((holder) => ({
      holder,
      copies: listHeldCopies(holder, copyPaths, namesWithoutComponent),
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
