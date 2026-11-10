import { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import type { IChangeSurfaces } from '../interfaces/i-change-surfaces.js';
import type { IPublicSurface } from '../interfaces/i-public-surface.js';
import type { ISurfaceChange } from '../interfaces/i-surface-change.js';
import type { ISurfaceSymbol } from '../interfaces/i-surface-symbol.js';
import type { ICompatibilityRules } from '../ports/compatibility-rules.port.js';

/** What the Go reader writes at the start of an interface's type text when only its own package can implement it. */
const sealedMarker = 'sealed ';

/** The symbols of each surface by path, built once per surface however many changes are judged. */
const symbolsByPathBySurface = new WeakMap<IPublicSurface, ReadonlyMap<string, ISurfaceSymbol>>();

/**
 * Finds a symbol of a surface by its path.
 *
 * @param surface - the surface.
 * @param path - the symbol's path.
 * @returns the symbol, or `undefined`.
 */
function findSymbol(surface: IPublicSurface, path: string): ISurfaceSymbol | undefined {
  let symbolsByPath = symbolsByPathBySurface.get(surface);
  if (symbolsByPath === undefined) {
    symbolsByPath = new Map(surface.symbols.map((symbol) => [symbol.path, symbol]));
    symbolsByPathBySurface.set(surface, symbolsByPath);
  }
  return symbolsByPath.get(path);
}

/**
 * Judges a method the head added: a method of a struct is additive, a method of an interface is
 * additive only when the interface is sealed, because anyone else's implementation lacks it.
 *
 * @param added - the added method.
 * @param head - the head surface, where its interface is looked up.
 * @returns `breaking` for a method of an open interface, else `additive`.
 */
function judgeAddedMethod(added: ISurfaceSymbol, head: IPublicSurface): CompatibilityVerdict {
  const owner = added.owner === null ? undefined : findSymbol(head, added.owner.path);
  const isOpenInterface =
    owner?.kind === SurfaceSymbolKind.interface && !owner.typeText.startsWith(sealedMarker);
  return isOpenInterface ? CompatibilityVerdict.breaking : CompatibilityVerdict.additive;
}

/**
 * Judges a symbol the head added. A required field breaks callers when it sits on a request type,
 * and the model cannot tell a request type from a response type, so it is `breaking` (ON-29).
 *
 * @param added - the added symbol.
 * @param head - the head surface.
 * @returns the verdict.
 */
function judgeAdded(added: ISurfaceSymbol | null, head: IPublicSurface): CompatibilityVerdict {
  if (added?.kind === SurfaceSymbolKind.method) {
    return judgeAddedMethod(added, head);
  }
  const isRequiredField = added?.kind === SurfaceSymbolKind.property && !added.isOptional;
  return isRequiredField ? CompatibilityVerdict.breaking : CompatibilityVerdict.additive;
}

/**
 * Judges an interface whose type text changed. The text lists embedded interfaces and a type set, so
 * a difference beyond the marker is another interface; the marker alone is whether it is sealed.
 *
 * @param before - the base's interface.
 * @param after - the head's.
 * @returns `breaking` for another body or an open interface now sealed (an outside implementation no
 *   longer compiles); `additive` for a sealed interface now open.
 */
function judgeInterface(before: ISurfaceSymbol, after: ISurfaceSymbol): CompatibilityVerdict {
  const body = (symbol: ISurfaceSymbol): string => symbol.typeText.replace(sealedMarker, '');
  const wasSealed = before.typeText.startsWith(sealedMarker);
  const isSealed = after.typeText.startsWith(sealedMarker);
  if (body(before) !== body(after) || (isSealed && !wasSealed)) {
    return CompatibilityVerdict.breaking;
  }
  return CompatibilityVerdict.additive;
}

/**
 * Judges a symbol present on both sides at one path.
 *
 * @param before - the base's symbol.
 * @param after - the head's.
 * @returns `breaking` for another kind or an optional flag that flipped; for an interface,
 *   {@link judgeInterface}; for anything else `breaking` when its type text differs, `neutral` when
 *   only a parameter name does.
 */
function judgeChanged(before: ISurfaceSymbol, after: ISurfaceSymbol): CompatibilityVerdict {
  if (before.kind !== after.kind || before.isOptional !== after.isOptional) {
    return CompatibilityVerdict.breaking;
  }
  if (before.typeText === after.typeText) {
    return CompatibilityVerdict.neutral;
  }
  return before.kind === SurfaceSymbolKind.interface
    ? judgeInterface(before, after)
    : CompatibilityVerdict.breaking;
}

/**
 * The compatibility rules of the Go target (F41, design §3.1.3). A Go caller passes arguments by
 * position, assigns functions and methods to typed variables, and implements the SDK's interfaces, so
 * any other signature is a break even where a call would still compile.
 *
 * @remarks
 * Evidence: the design (§3.1.3, "Go") sets the sealed-interface rule and the struct-field rule, and
 * task 540 the field and `param.Opt` rules; they follow the concepts of `apidiff`
 * (golang.org/x/exp/apidiff, the tool Go's own release checks use) and the Go 1 compatibility promise
 * (go.dev/doc/go1compat). Neither document was fetched for this task (no network read), so the
 * wording here is the design's, not a quotation.
 * - `added` is `additive`: a function, type, constant, variable, a method of a struct, a field that is
 *   optional, and a method of a sealed interface (only its own package implements it, so no one else's
 *   type lacks the method). A method of an open interface is `breaking`: every outside implementation
 *   stops satisfying it. Adding a field to a struct is the exemption the Go 1 promise itself lists as
 *   compatible, with its two stated caveats (unkeyed literals and `==` on the struct); the model does
 *   not record how a caller uses a struct, so neither caveat is detected (UNCONFIRMED, stainlex-own).
 * - `removed` and `renamed` are `breaking`, a field included.
 * - `changed` is `breaking` for another kind, an optional flag that flipped, or another type text:
 *   a field, parameter or return type, a parameter added or dropped (a variadic one too, since the
 *   function's type changes), a constant's value, an alias target. This covers a `param.Opt[T]` field
 *   changed to `T` (its type text differs) and the reverse. A renamed parameter is `neutral`: the type
 *   text carries no parameter names.
 * - An `ownerMoved` is `neutral`, as for TypeScript.
 *
 * Stainlex-own and UNCONFIRMED against Stainless (controller ruling ON-29): the model records no input
 * or output direction, so these lean toward `breaking`:
 * - a new required field of an existing struct is `breaking` (a request type breaks callers, though a
 *   response type may gain one harmlessly); a new `param.Opt[T]` field, or one tagged `omitempty` or
 *   `omitzero`, is `additive`;
 * - an optional field made required, and the reverse, is `breaking`.
 *
 * Stainlex-own and UNCONFIRMED, where the direction is known: a sealed interface made open is
 * `additive` (nothing that compiled stops compiling), an open one made sealed `breaking`, and an
 * interface whose embedded interfaces or type set differ `breaking`.
 */
export class GoCompatibilityRules implements ICompatibilityRules {
  readonly target = 'go';

  /**
   * Judges one change.
   *
   * @param change - a change of two Go surfaces.
   * @param surfaces - the surfaces it was found between; the head's tells whether an interface that
   *   gained a method is sealed.
   * @returns what the change means for existing callers.
   */
  judge(change: ISurfaceChange, surfaces: IChangeSurfaces): CompatibilityVerdict {
    if (change.kind === SurfaceChangeKind.added) {
      return judgeAdded(change.head, surfaces.head);
    }
    if (change.kind === SurfaceChangeKind.ownerMoved) {
      return CompatibilityVerdict.neutral;
    }
    if (change.kind === SurfaceChangeKind.changed && change.base !== null && change.head !== null) {
      return judgeChanged(change.base, change.head);
    }
    return CompatibilityVerdict.breaking;
  }
}
