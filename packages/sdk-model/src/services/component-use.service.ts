import { type IJsonObject, isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import { isNullSchema } from '../constants/null-schema.constant.js';
import { SpecNodeKind } from '../enums/spec-node-kind.enum.js';
import type { IExtensionNode } from '../interfaces/i-extension-node.js';
import type { IExtensionWalk } from '../interfaces/i-extension-walk.js';

/**
 * Records, for the extension scan, where each component schema is used (M2a task 9, F-3): the kind
 * of every node that `$ref`s it, so `ExtensionScopeService` honours a component's skip and
 * deprecation only where every use is one the SDK model reads them through.
 *
 * @remarks
 * Split out of `ExtensionScanService` to keep it under the file cap. Nodes are recorded parent
 * first, as the scan walks them, so a parameter's or a union's record is in place before its
 * schema's or its entries' (fix round 1).
 */
export class ComponentUseService {
  /**
   * @param specPointerService - writes the pointers the walk is keyed by.
   */
  constructor(private readonly specPointerService: SpecPointerService) {}

  /**
   * Records each component schema a node uses (M2a task 9): its own `$ref` under its kind, and its
   * `allOf` entries' `$ref`s, a lone entry's under the node's kind (the entry stands for the node)
   * and any other under `schema`. An `allOf` entry is recorded by the schema holding it, never by
   * itself, because only that schema knows whether the entry is alone. A node the SDK model reads
   * no extension through for its kind (a collapsed union entry, a path parameter's schema) counts
   * as `schema` (fix round 1). A path parameter's own schema is recorded too.
   *
   * @param owner - the node, with its kind and path.
   * @param walk - receives the uses, the `allOf` holders' kinds, the path parameters' schemas and the
   *   collapsed union entries.
   */
  recordUses(owner: IExtensionNode, walk: IExtensionWalk): void {
    const { node, segments } = owner;
    const pointer = this.specPointerService.format(segments);
    if (owner.kind === SpecNodeKind.parameter) {
      this.recordParameterSchema(owner, walk);
    }
    const kind = this.resolveUseKind(owner.kind, pointer, walk);
    this.recordCollapsedVariants(owner, walk);
    const isAllOfEntry = owner.kind === SpecNodeKind.schema && segments.at(-2) === 'allOf';
    if (!isAllOfEntry) {
      this.recordUse(node.$ref, kind, walk);
    }
    this.recordAllOfUses(node, pointer, kind, walk);
  }

  /**
   * Records a schema's `allOf` entries' uses: a lone entry's under the schema's kind, any other's
   * under `schema`; and the schema's kind, which an entry's `x-stainless-skip: true` skips.
   */
  private recordAllOfUses(
    node: IJsonObject,
    pointer: string,
    kind: SpecNodeKind,
    walk: IExtensionWalk,
  ): void {
    const entries = isJsonArray(node.allOf) ? node.allOf : [];
    if (entries.length > 0) {
      walk.allOfOwnerKinds.set(pointer, kind);
    }
    const entryKind = entries.length === 1 ? kind : SpecNodeKind.schema;
    for (const entry of entries) {
      this.recordUse(isJsonObject(entry) ? entry.$ref : undefined, entryKind, walk);
    }
  }

  /**
   * Resolves the kind a node's uses count as: `schema` for a union entry the model collapses to or
   * does not read, and for a path parameter's schema, which TypeScript neither leaves out nor tags.
   */
  private resolveUseKind(kind: SpecNodeKind, pointer: string, walk: IExtensionWalk): SpecNodeKind {
    const isContentSchema =
      kind === SpecNodeKind.schema && walk.parameterContentSchemaPointers.has(pointer);
    const parameterKind = isContentSchema ? SpecNodeKind.parameterSchema : kind;
    const isCollapsed =
      kind === SpecNodeKind.unionVariant && walk.collapsedVariantPointers.has(pointer);
    const isPathSchema =
      parameterKind === SpecNodeKind.parameterSchema &&
      walk.pathParameterSchemaPointers.has(pointer);
    return isCollapsed || isPathSchema ? SpecNodeKind.schema : parameterKind;
  }

  /**
   * Records the schema a parameter is typed from, as `MethodParameterService` picks it: its own
   * `schema`, else its first `content` media type's (fix round 3, N1); and, for a path parameter,
   * that schema as a path parameter's.
   */
  private recordParameterSchema(owner: IExtensionNode, walk: IExtensionWalk): void {
    const { node, segments } = owner;
    const mediaType = this.findContentMediaType(node);
    const schemaPointer = this.specPointerService.format(
      mediaType === null ? [...segments, 'schema'] : [...segments, 'content', mediaType, 'schema'],
    );
    if (mediaType !== null) {
      walk.parameterContentSchemaPointers.add(schemaPointer);
    }
    if (node.in === 'path') {
      walk.pathParameterSchemaPointers.add(schemaPointer);
    }
  }

  /**
   * Finds the media type whose schema types a parameter written without a `schema`: its first
   * `content` entry, when that has a schema; `null` otherwise.
   */
  private findContentMediaType(node: IJsonObject): string | null {
    const { content } = node;
    if (node.schema !== undefined || content === undefined || !isJsonObject(content)) {
      return null;
    }
    const [mediaType, entry] = Object.entries(content)[0] ?? [];
    return mediaType !== undefined && isJsonObject(entry) && entry.schema !== undefined
      ? mediaType
      : null;
  }

  /**
   * Records the union entries the SDK model does not build as variants, as `UnionModelService`
   * reads a union: its `oneOf`, else its `anyOf`; a sole non-null entry with no `discriminator`
   * collapses to that entry, and an `anyOf` beside a `oneOf` is not read.
   */
  private recordCollapsedVariants(owner: IExtensionNode, walk: IExtensionWalk): void {
    const { node, segments } = owner;
    const listKey = node.oneOf === undefined ? 'anyOf' : 'oneOf';
    const soleIndex = this.findSoleVariantIndex(node, listKey);
    const unread = listKey === 'oneOf' && isJsonArray(node.anyOf) ? node.anyOf : [];
    const tails = [
      ...(soleIndex === null ? [] : [[listKey, String(soleIndex)]]),
      ...unread.map((_entry, index) => ['anyOf', String(index)]),
    ];
    for (const tail of tails) {
      walk.collapsedVariantPointers.add(this.specPointerService.format([...segments, ...tail]));
    }
  }

  /**
   * Finds the one non-null entry of a union list with no `discriminator`, which the union
   * collapses to; `null` when the list has none, or more than one.
   */
  private findSoleVariantIndex(node: IJsonObject, listKey: string): number | null {
    const list = node[listKey];
    const entries = list !== undefined && isJsonArray(list) ? list : [];
    const variantIndexes = entries.flatMap((entry, index) =>
      isJsonObject(entry) && isNullSchema(entry) ? [] : [index],
    );
    const [soleIndex, ...otherIndexes] = variantIndexes;
    return soleIndex !== undefined && otherIndexes.length === 0 && node.discriminator === undefined
      ? soleIndex
      : null;
  }

  /** Records one use of the component a `$ref` names, if the value is a `$ref`. */
  private recordUse(
    reference: JsonValue | undefined,
    kind: SpecNodeKind,
    walk: IExtensionWalk,
  ): void {
    if (typeof reference === 'string') {
      walk.useReferences.set(reference, [...(walk.useReferences.get(reference) ?? []), kind]);
    }
  }
}
