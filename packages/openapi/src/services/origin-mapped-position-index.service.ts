import type { IConfigLocation, ISpecLocation } from '@stainlex/diagnostics';

import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { IConfigOrigin } from '../interfaces/i-config-origin.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';

/**
 * Builds the position index of a bundled spec, which answers every pointer with the file and line
 * the node was read from (F1), and the config entry that wrote it (F5).
 *
 * @remarks
 * A pointer is mapped through the origin with the longest prefix that contains it, on a segment
 * boundary, so `/components/schemas/Card` never claims `/components/schemas/CardHolder`. The rest
 * of the pointer is then looked up in that file's own index. The returned location carries the
 * file's own pointer, because that is what the user can find in the file. Config origins are
 * matched the same way, so a node inside a written subtree names the entry that wrote it.
 *
 * The transform stage moves subtrees around, so this service also re-addresses origins when a
 * subtree moves: an edit keeps every node pointing at the line it was read from.
 */
export class OriginMappedPositionIndexService {
  /**
   * Builds the index.
   *
   * @param bundled - the bundled spec, with its origins and each file's own index.
   * @param configOrigins - the subtrees transforms wrote; none before the transform stage.
   * @returns the index.
   */
  build(
    bundled: IBundledSpec,
    configOrigins: readonly IConfigOrigin[] = [],
  ): IPointerPositionIndex {
    const originsByLength = this.sortByPrefixLength(bundled.origins);
    const configOriginsByLength = this.sortByPrefixLength(configOrigins);
    return {
      positionOf: (jsonPointer) =>
        this.locate(jsonPointer, originsByLength, configOriginsByLength, bundled),
      configOriginOf: (jsonPointer): IConfigLocation | null =>
        this.findCovering(configOriginsByLength, jsonPointer)?.location ?? null,
    };
  }

  /**
   * Re-addresses the source origins of a subtree to another pointer, as a copy or a move does.
   *
   * @param origins - the origins before the edit.
   * @param fromPointer - the subtree's pointer before the edit.
   * @param toPointer - its pointer after.
   * @returns the origins that map the subtree at `toPointer` to the lines the subtree at
   *   `fromPointer` maps to: one for `toPointer` itself, and each origin inside the subtree.
   * @remarks
   * The one for `toPointer` is needed whenever the subtree's origin is an ancestor's: under the
   * new pointer, that ancestor would otherwise map it to whatever sits at the new pointer in the
   * file, or to nothing.
   */
  rebaseOrigins(
    origins: readonly IPointerOrigin[],
    fromPointer: string,
    toPointer: string,
  ): IPointerOrigin[] {
    const covering = this.findCovering(this.sortByPrefixLength(origins), fromPointer);
    const inner = this.reprefixOrigins(origins, fromPointer, toPointer);
    if (covering === undefined || covering.pointerPrefix === fromPointer) {
      return inner;
    }
    const rest = fromPointer.slice(covering.pointerPrefix.length);
    return [
      { ...covering, pointerPrefix: toPointer, sourcePointer: `${covering.sourcePointer}${rest}` },
      ...inner,
    ];
  }

  /**
   * Re-addresses the origins at or inside a subtree to another pointer.
   *
   * @param origins - the origins before the edit.
   * @param fromPointer - the subtree's pointer before the edit.
   * @param toPointer - its pointer after.
   * @returns only the re-addressed origins; the caller keeps the rest.
   */
  reprefixOrigins<T extends IPointerOrigin | IConfigOrigin>(
    origins: readonly T[],
    fromPointer: string,
    toPointer: string,
  ): T[] {
    return origins
      .filter(({ pointerPrefix }) => this.isWithin(pointerPrefix, fromPointer))
      .map((origin) => ({
        ...origin,
        pointerPrefix: `${toPointer}${origin.pointerPrefix.slice(fromPointer.length)}`,
      }));
  }

  /**
   * Drops the origins at or inside any of the given subtrees.
   *
   * @param origins - the origins.
   * @param jsonPointers - the subtrees whose origins no longer apply.
   * @returns the origins outside them.
   */
  dropOrigins<T extends IPointerOrigin | IConfigOrigin>(
    origins: readonly T[],
    jsonPointers: readonly string[],
  ): T[] {
    return origins.filter(
      ({ pointerPrefix }) => !jsonPointers.some((pointer) => this.isWithin(pointerPrefix, pointer)),
    );
  }

  /**
   * Maps a pointer to its source line, or to none when a transform wrote it: a written node is
   * not in any spec file, and the file's line at the same pointer belongs to a node that is gone.
   * A subtree copied or moved from the spec carries a source origin as specific as its config
   * origin, so it keeps the lines it was copied from.
   */
  private locate(
    jsonPointer: string,
    originsByLength: readonly IPointerOrigin[],
    configOriginsByLength: readonly IConfigOrigin[],
    bundled: IBundledSpec,
  ): ISpecLocation | null {
    const origin = this.findCovering(originsByLength, jsonPointer);
    const writer = this.findCovering(configOriginsByLength, jsonPointer);
    if (
      origin === undefined ||
      (writer !== undefined && writer.pointerPrefix.length > origin.pointerPrefix.length)
    ) {
      return null;
    }
    const sourcePointer = `${origin.sourcePointer}${jsonPointer.slice(origin.pointerPrefix.length)}`;
    return bundled.positionsByFile.get(origin.file)?.positionOf(sourcePointer) ?? null;
  }

  /** Finds the origin with the longest prefix containing the pointer, in a list sorted by length. */
  private findCovering<T extends IPointerOrigin | IConfigOrigin>(
    originsByLength: readonly T[],
    jsonPointer: string,
  ): T | undefined {
    return originsByLength.find(({ pointerPrefix }) => this.isWithin(jsonPointer, pointerPrefix));
  }

  /** Sorts longest prefix first; the sort is stable, so equal lengths keep their order. */
  private sortByPrefixLength<T extends IPointerOrigin | IConfigOrigin>(origins: readonly T[]): T[] {
    return [...origins].sort(
      (left, right) => right.pointerPrefix.length - left.pointerPrefix.length,
    );
  }

  /** Whether a pointer is the prefix itself or lies under it, on a segment boundary. */
  private isWithin(jsonPointer: string, prefix: string): boolean {
    return jsonPointer === prefix || jsonPointer.startsWith(`${prefix}/`);
  }
}
