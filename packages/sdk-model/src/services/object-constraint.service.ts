import type { OpenApiSchemaNode, ReferenceResolverService } from '@stainlex/openapi';

import type { ISpecContext } from '../interfaces/i-spec-context.js';

/**
 * Reads the keywords of an object schema that constrain its properties beyond their own types
 * (F7, F19): which property the server sets (`readOnly`).
 *
 * @remarks
 * Reads the schema as written, following each `$ref` without reporting it: the type build that
 * runs beside it reports a dangling or looping reference once.
 */
export class ObjectConstraintService {
  /**
   * @param referenceResolverService - looks a `$ref` up without reporting it.
   */
  constructor(private readonly referenceResolverService: ReferenceResolverService) {}

  /**
   * Tells whether a property's schema marks it `readOnly`: on the schema itself, on the schema its
   * `$ref` names (hop by hop), or on any of its `allOf` entries, at any depth.
   *
   * @param node - the property's schema as written.
   * @param context - the spec the references resolve in.
   * @returns `true` when any of them says `readOnly: true`. A reference met again on the way is not
   *   followed twice, so a cycle ends.
   * @remarks
   * OpenAPI puts the marker on the property's own schema. A spec that writes
   * `allOf: [{$ref}, {readOnly: true}]` or a `$ref` to a `readOnly` component means the same, so
   * all three are read alike; how Stainless reads the last two is UNCONFIRMED.
   */
  isReadOnly(node: OpenApiSchemaNode, context: ISpecContext): boolean {
    return this.findReadOnly(node, context, []);
  }

  /** Looks for `readOnly: true` through a node's `$ref` and `allOf`, skipping references seen. */
  private findReadOnly(
    node: OpenApiSchemaNode,
    context: ISpecContext,
    seenReferences: readonly string[],
  ): boolean {
    if (typeof node === 'boolean') {
      return false;
    }
    if (node.readOnly === true) {
      return true;
    }
    const reference = node.$ref;
    if (reference !== undefined) {
      const target = seenReferences.includes(reference)
        ? null
        : this.referenceResolverService.lookUp(context.spec, reference);
      return target !== null && this.findReadOnly(target, context, [...seenReferences, reference]);
    }
    return (node.allOf ?? []).some((entry) => this.findReadOnly(entry, context, seenReferences));
  }
}
