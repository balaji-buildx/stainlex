import { ExtensionPlacement } from '../enums/extension-placement.enum.js';
import { SpecNodeKind } from '../enums/spec-node-kind.enum.js';

/**
 * The placements an object holds because of where it sits, before its own content adds more (an
 * `enum`, an array type, a request body's `$ref`).
 *
 * @remarks
 * A kind not listed holds none: an extension on it is misplaced. Any property can be a pagination
 * property, because the pagination scheme that would single one out lives in the config and the scan
 * has not read it (UNCONFIRMED, D38). So can a parameter schema: the reference Anthropic spec puts
 * `x-stainless-pagination-property` on request query-parameter schemas (UNCONFIRMED, D38).
 */
export const nodeKindPlacements: Readonly<
  Partial<Record<SpecNodeKind, readonly ExtensionPlacement[]>>
> = {
  [SpecNodeKind.operation]: [ExtensionPlacement.operation],
  [SpecNodeKind.parameter]: [ExtensionPlacement.parameter],
  [SpecNodeKind.mediaType]: [ExtensionPlacement.mediaType],
  [SpecNodeKind.requestBodyMediaType]: [ExtensionPlacement.mediaType],
  [SpecNodeKind.securityScheme]: [ExtensionPlacement.securityScheme],
  [SpecNodeKind.schema]: [ExtensionPlacement.schema],
  [SpecNodeKind.parameterSchema]: [
    ExtensionPlacement.schema,
    ExtensionPlacement.paginationProperty,
    ExtensionPlacement.parameterSchema,
  ],
  [SpecNodeKind.requestBodySchema]: [
    ExtensionPlacement.schema,
    ExtensionPlacement.requestBodySchema,
  ],
  [SpecNodeKind.property]: [
    ExtensionPlacement.schema,
    ExtensionPlacement.property,
    ExtensionPlacement.paginationProperty,
  ],
  [SpecNodeKind.unionVariant]: [ExtensionPlacement.schema, ExtensionPlacement.unionVariant],
};
