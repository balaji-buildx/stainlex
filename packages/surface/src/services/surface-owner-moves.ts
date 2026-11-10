import { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import type { IOwnerMove } from '../interfaces/i-owner-move.js';
import type { ISurfaceChange } from '../interfaces/i-surface-change.js';
import type { ISurfaceSymbol } from '../interfaces/i-surface-symbol.js';
import { compareOrdinal } from './surface-type-text.js';

/**
 * Lists the owner path each declaration's members are listed under, from the members' own `owner`.
 *
 * @param symbols - a surface's symbols.
 * @returns the owner paths of each declaration; a declaration with members under several paths has
 *   several, which is not a move.
 */
function listOwnerPaths(symbols: readonly ISurfaceSymbol[]): Map<string, Set<string>> {
  const pathsByDeclaration = new Map<string, Set<string>>();
  for (const { owner } of symbols) {
    if (owner !== null) {
      const paths = pathsByDeclaration.get(owner.declaration) ?? new Set<string>();
      paths.add(owner.path);
      pathsByDeclaration.set(owner.declaration, paths);
    }
  }
  return pathsByDeclaration;
}

/**
 * Gives the one owner path of a declaration.
 *
 * @param paths - the declaration's owner paths on one side.
 * @returns the path, or `undefined` when there is none or more than one.
 */
function findSoleOwner(paths: ReadonlySet<string> | undefined): string | undefined {
  const [first, ...others] = paths ?? [];
  return others.length === 0 ? first : undefined;
}

/**
 * Writes where a base member sits once its declaration's owner path is the head's.
 *
 * @param symbol - a member symbol.
 * @param move - its declaration's move.
 * @returns the symbol with its path and owner rewritten.
 */
function relocateMember(symbol: ISurfaceSymbol, move: IOwnerMove): ISurfaceSymbol {
  return {
    ...symbol,
    path: `${move.to}${symbol.path.slice(move.from.length)}`,
    owner: { declaration: move.declaration, path: move.to },
  };
}

/**
 * Finds the declarations whose members moved to another owner path: members under exactly one path on
 * each side, and not the same one. The re-export that takes over the listing is the usual cause (a
 * same-name `Client.Item` shallower than `Client.Items.Item`); the declaration itself is unchanged.
 * A move is skipped when a base symbol already sits at a path the members would move to, since the
 * diff could no longer tell the two apart.
 *
 * @param base - the base surface's symbols.
 * @param head - the head surface's symbols.
 * @returns the moves, in ordinal order of the declaration.
 */
export function listOwnerMoves(
  base: readonly ISurfaceSymbol[],
  head: readonly ISurfaceSymbol[],
): IOwnerMove[] {
  const basePaths = new Set(base.map((symbol) => symbol.path));
  const headOwners = listOwnerPaths(head);
  const moves: IOwnerMove[] = [];
  for (const [declaration, fromPaths] of listOwnerPaths(base)) {
    const from = findSoleOwner(fromPaths);
    const to = findSoleOwner(headOwners.get(declaration));
    if (from !== undefined && to !== undefined && from !== to) {
      const move = { declaration, from, to };
      const isFree = base.every(
        (symbol) =>
          symbol.owner?.declaration !== declaration ||
          !basePaths.has(relocateMember(symbol, move).path),
      );
      if (isFree) {
        moves.push(move);
      }
    }
  }
  return moves.sort((left, right) => compareOrdinal(left.declaration, right.declaration));
}

/**
 * Rewrites the base's members to sit under their head owner path, so the diff compares each member
 * with its own counterpart. A reported removed member then carries its head-side path.
 *
 * @param base - the base surface's symbols.
 * @param moves - the {@link listOwnerMoves} of the two surfaces.
 * @returns the symbols, with each moved declaration's members relocated.
 */
export function relocateMembers(
  base: readonly ISurfaceSymbol[],
  moves: readonly IOwnerMove[],
): ISurfaceSymbol[] {
  const moveByDeclaration = new Map(moves.map((move) => [move.declaration, move]));
  return base.map((symbol) => {
    const move =
      symbol.owner === null ? undefined : moveByDeclaration.get(symbol.owner.declaration);
    return move === undefined ? symbol : relocateMember(symbol, move);
  });
}

/**
 * Gives the changes of a diff over relocated members their base symbols back: a relocated base member
 * is reported as the symbol the base surface has, at the path it has there, so a `removed` change
 * names a path the base really held (the `ISurfaceChange.path` contract).
 *
 * @param changes - the changes of a diff whose base was {@link relocateMembers}.
 * @param base - the base surface's symbols, as the surface holds them.
 * @param relocated - the same symbols after {@link relocateMembers}, in the same order.
 * @returns the changes; a `removed` change takes its base path, a `renamed` one its `renamedFrom`.
 */
export function restoreBaseSymbols(
  changes: readonly ISurfaceChange[],
  base: readonly ISurfaceSymbol[],
  relocated: readonly ISurfaceSymbol[],
): ISurfaceChange[] {
  const originalByRelocatedPath = new Map(
    base.map((symbol, index) => [relocated[index]?.path ?? symbol.path, symbol]),
  );
  return changes.map((change) => {
    const original =
      change.base === null ? undefined : originalByRelocatedPath.get(change.base.path);
    if (original === undefined) {
      return change;
    }
    return {
      ...change,
      base: original,
      path: change.kind === SurfaceChangeKind.removed ? original.path : change.path,
      renamedFrom: change.kind === SurfaceChangeKind.renamed ? original.path : change.renamedFrom,
    };
  });
}

/**
 * Reports each owner move as one change.
 *
 * @param moves - the moves.
 * @param base - the base surface's symbols.
 * @param head - the head surface's symbols.
 * @returns one `ownerMoved` change per move, at the head's owner path, with the owner symbol of each
 *   side (`null` where the owner is no symbol).
 */
export function toOwnerMoveChanges(
  moves: readonly IOwnerMove[],
  base: readonly ISurfaceSymbol[],
  head: readonly ISurfaceSymbol[],
): ISurfaceChange[] {
  return moves.map((move) => ({
    kind: SurfaceChangeKind.ownerMoved,
    path: move.to,
    renamedFrom: move.from,
    base: base.find((symbol) => symbol.path === move.from) ?? null,
    head: head.find((symbol) => symbol.path === move.to) ?? null,
  }));
}
