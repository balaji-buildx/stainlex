import type { ISpecLocation } from '@stainlex/diagnostics';

import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';

/**
 * Builds the position index of a bundled spec, which answers every pointer with the file and line
 * the node was read from (F1).
 *
 * @remarks
 * A pointer is mapped through the origin with the longest prefix that contains it, on a segment
 * boundary, so `/components/schemas/Card` never claims `/components/schemas/CardHolder`. The rest
 * of the pointer is then looked up in that file's own index. The returned location carries the
 * file's own pointer, because that is what the user can find in the file.
 */
export class OriginMappedPositionIndexService {
  /**
   * Builds the index.
   *
   * @param bundled - the bundled spec, with its origins and each file's own index.
   * @returns the index. `configOriginOf` answers `null` until transforms are applied (F5).
   */
  build(bundled: IBundledSpec): IPointerPositionIndex {
    const originsByLength = [...bundled.origins].sort(
      (left, right) => right.pointerPrefix.length - left.pointerPrefix.length,
    );
    return {
      positionOf: (jsonPointer) => this.locate(jsonPointer, originsByLength, bundled),
      configOriginOf: () => null,
    };
  }

  private locate(
    jsonPointer: string,
    originsByLength: readonly IPointerOrigin[],
    bundled: IBundledSpec,
  ): ISpecLocation | null {
    const origin = originsByLength.find(
      ({ pointerPrefix }) =>
        jsonPointer === pointerPrefix || jsonPointer.startsWith(`${pointerPrefix}/`),
    );
    if (origin === undefined) {
      return null;
    }
    const sourcePointer = `${origin.sourcePointer}${jsonPointer.slice(origin.pointerPrefix.length)}`;
    return bundled.positionsByFile.get(origin.file)?.positionOf(sourcePointer) ?? null;
  }
}
