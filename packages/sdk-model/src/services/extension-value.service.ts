import { type IJsonObject, isJsonArray, type JsonValue } from '@stainlex/config';
import type { ReferenceResolverService } from '@stainlex/openapi';

import { extensionShapeRules } from '../constants/extension-shape-rules.constant.js';
import { nodeKindPlacements } from '../constants/node-kind-placements.constant.js';
import { ExtensionPlacement } from '../enums/extension-placement.enum.js';
import { SpecNodeKind } from '../enums/spec-node-kind.enum.js';
import type { IExtensionDefinition } from '../interfaces/i-extension-definition.js';
import type { IExtensionSite } from '../interfaces/i-extension-site.js';
import type { IExtensionWalk } from '../interfaces/i-extension-walk.js';

/** The extension whose value replaces the schema it sits on (F8). */
export const overrideSchemaName = 'x-stainless-override-schema';

/**
 * Judges an extension's value for the extension scan, beyond where it sits (F8): its shape, and
 * what an `x-stainless-override-schema` replaces: which values replace a schema, which nodes are
 * schemas, which extensions a replacement leaves unread, and where a node inside an override
 * stands; and which placements a node holds.
 *
 * @remarks
 * Generation reads the typed document, where a valid override has replaced its schema
 * (`OpenApiNormaliserService`), while the scan reads the bundled document. These answers keep the
 * two in step: an override value is scanned as the schema it replaces and judged at its owner's
 * pointer, and an extension in the replaced schema (beside the override, or anywhere beneath the
 * schema outside the override value) is never read.
 */
export class ExtensionValueService {
  /**
   * @param referenceResolverService - tells a valid schema object from any other value.
   */
  constructor(private readonly referenceResolverService: ReferenceResolverService) {}

  /**
   * Whether a node of this kind is a schema: the only kind an override can replace.
   *
   * @param kind - the node's kind.
   * @returns whether the kind holds the schema placement.
   */
  isSchemaKind(kind: SpecNodeKind): boolean {
    return nodeKindPlacements[kind]?.includes(ExtensionPlacement.schema) === true;
  }

  /**
   * Whether an override value replaces its schema: a schema object, as a `$ref` target must be.
   *
   * @param value - the value, if there is one.
   * @returns whether it is a valid schema object.
   */
  isSchemaValue(value: JsonValue | undefined): boolean {
    return value !== undefined && this.referenceResolverService.toSchema(value) !== null;
  }

  /**
   * Whether generation never reads an extension because a valid override replaces the schema it
   * sits in: beside the override, or anywhere in the original subtree outside the override value.
   *
   * @param site - the extension.
   * @param overriddenPointers - the pointers of the schemas a valid override replaces.
   * @returns whether the extension is left unread.
   */
  isReplaced(site: IExtensionSite, overriddenPointers: ReadonlySet<string>): boolean {
    const pointer = site.nodePointer;
    return [...overriddenPointers].some((replacedPointer) => {
      const overridePointer = `${replacedPointer}/${overrideSchemaName}`;
      const isInOverride = pointer === overridePointer || pointer.startsWith(`${overridePointer}/`);
      const isBeside = pointer === replacedPointer && site.name !== overrideSchemaName;
      return isBeside || (pointer.startsWith(`${replacedPointer}/`) && !isInOverride);
    });
  }

  /**
   * The pointer of the schema a node stands for: an override value stands where its owner does.
   *
   * @param nodePointer - the node's pointer in the bundled document.
   * @returns the pointer without its `x-stainless-override-schema` segments.
   */
  toReplacedPointer(nodePointer: string): string {
    return nodePointer.replaceAll(`/${overrideSchemaName}`, '');
  }

  /**
   * Says what an extension's value must be when it is not: the JSON kind its catalogue row names,
   * then the two checks a kind cannot express (a schema object, an object schema).
   *
   * @param site - the extension.
   * @param definition - its catalogue row.
   * @returns the expectation, or `null` when the value is well shaped.
   */
  findShapeProblem(site: IExtensionSite, definition: IExtensionDefinition): string | null {
    const value = site.node[site.name];
    const shapeRule = definition.shape === null ? null : extensionShapeRules[definition.shape];
    if (shapeRule !== null && !shapeRule.isSatisfiedBy(value)) {
      return shapeRule.description;
    }
    return this.findValueProblem(site);
  }

  /**
   * Checks what no JSON kind expresses: an override must be a schema object, and an empty-object
   * marker must sit on an object schema or an untyped one.
   *
   * @returns the expectation, or `null` when the value meets it.
   */
  private findValueProblem(site: IExtensionSite): string | null {
    if (site.name === overrideSchemaName && !this.isSchemaValue(site.node[overrideSchemaName])) {
      return 'a schema object';
    }
    const isTypedNonObject = !this.isObjectOrUntyped(site.node.type);
    const isEmptyObjectMarker =
      site.name === 'x-stainless-empty-object' && site.node[site.name] === true;
    return isEmptyObjectMarker && isTypedNonObject
      ? 'on a schema whose type is object, or that has no type'
      : null;
  }

  /**
   * Whether a schema's `type` is absent or object, a 3.1 type list naming `object` included.
   *
   * @param type - the schema's `type`.
   * @returns `true` for an object or untyped schema.
   */
  isObjectOrUntyped(type: JsonValue | undefined): boolean {
    return (
      type === undefined || type === 'object' || (Array.isArray(type) && type.includes('object'))
    );
  }

  /**
   * Lists every placement an object holds: the ones its position gives it, plus the ones its own
   * content adds.
   *
   * @param site - the extension, with the object it sits on.
   * @param walk - the scan's walk, with the request-body and parameter-schema references.
   * @returns the placements.
   */
  listNodePlacements(site: IExtensionSite, walk: IExtensionWalk): readonly ExtensionPlacement[] {
    const placements = [...(nodeKindPlacements[site.kind] ?? [])];
    const reference = `#${this.toReplacedPointer(site.nodePointer)}`;
    if (site.kind === SpecNodeKind.schema && walk.requestBodyReferences.has(reference)) {
      placements.push(ExtensionPlacement.requestBodySchema);
    }
    if (site.kind === SpecNodeKind.schema && walk.parameterSchemaReferences.has(reference)) {
      placements.push(ExtensionPlacement.paginationProperty);
    }
    return [...placements, ...this.listContentPlacements(site.node, placements)];
  }

  /**
   * Lists what an object's own `enum`, `const` and `type` add to the placements its position gave it.
   *
   * @remarks
   * A `const` is a one-value enum: the reference Anthropic spec puts `x-stainless-nominal` on
   * `{const, description}` union variants (UNCONFIRMED, D38).
   */
  private listContentPlacements(
    node: IJsonObject,
    placements: readonly ExtensionPlacement[],
  ): readonly ExtensionPlacement[] {
    const contentPlacements: ExtensionPlacement[] = [];
    const enumValues = this.listEnumValues(node);
    if (placements.includes(ExtensionPlacement.schema) && enumValues !== null) {
      contentPlacements.push(ExtensionPlacement.enumSchema);
      if (enumValues.length === 1) {
        contentPlacements.push(ExtensionPlacement.singleValueEnum);
      }
    }
    if (placements.includes(ExtensionPlacement.property) && this.isArrayType(node.type)) {
      contentPlacements.push(ExtensionPlacement.arrayProperty);
    }
    return contentPlacements;
  }

  /** Reads a schema's `enum`, or its `const` as the one-value enum it is; `null` for neither. */
  private listEnumValues(node: IJsonObject): readonly JsonValue[] | null {
    if (Object.hasOwn(node, 'const')) {
      return [node.const ?? null];
    }
    const enumValues = node.enum;
    return enumValues !== undefined && isJsonArray(enumValues) ? enumValues : null;
  }

  private isArrayType(type: JsonValue | undefined): boolean {
    return type === 'array' || (Array.isArray(type) && type.includes('array'));
  }
}
