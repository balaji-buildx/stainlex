import type { IOpenApiSchema, OpenApiSchemaNode, SpecPointerService } from '@stainlex/openapi';

import { isFileSchema, openApi31Prefix } from '../constants/schema-shape.constant.js';
import type { ILocatedSchemaNode } from '../interfaces/i-located-schema-node.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { IUploadSchemaWalk } from '../interfaces/i-upload-schema-walk.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { SchemaReferenceWalkService } from './schema-reference-walk.service.js';

/** The keywords whose entries are composed into a schema, each walked for a file (F15). */
const compositionKeys = ['allOf', 'anyOf', 'oneOf'] as const;

/**
 * Walks a multipart body's schemas, through every `$ref`, for one kind of schema (F15): a
 * `format: binary` that is not a string, a declared model that holds a file, or any file at all.
 *
 * @remarks
 * `UploadSchemaWalkService` is an unconfirmed name (M2b task 69). It was moved out of
 * `MediaTypeChoiceService` so that `TypeReferenceService` can ask whether a `$ref` holds a file
 * without a dependency cycle: it depends only on the reference walk, never on the type builder.
 */
export class UploadSchemaWalkService {
  /**
   * @param schemaReferenceWalkService - follows a `$ref` chain to the schema it ends at.
   * @param schemaDiagnosticService - turns a `$ref` into the pointer of the schema it names.
   * @param specPointerService - parses and writes the pointer of each child schema walked.
   */
  constructor(
    private readonly schemaReferenceWalkService: SchemaReferenceWalkService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Follows a schema's `$ref` chain to the first schema that is not a reference, without
   * reporting a dangling hop or a loop.
   *
   * @param schema - the schema as written.
   * @param context - the spec.
   * @returns that schema, or `null`.
   * @see SchemaReferenceWalkService.findSchema
   */
  findSchema(schema: IOpenApiSchema, context: ISpecContext): IOpenApiSchema | null {
    return this.schemaReferenceWalkService.findSchema(schema, context);
  }

  /**
   * Tells whether a schema holds a file at any depth: a binary string, or a 3.1 `contentMediaType`
   * string (`isFileSchema`), reached through its properties, compositions, items, extra keys and
   * every `$ref`, each once.
   *
   * @param schema - the schema as written, a `$ref` included.
   * @param jsonPointer - where it sits.
   * @param context - the spec, whose version decides what a file is.
   * @returns `true` when one is found.
   */
  holdsFile(schema: IOpenApiSchema, jsonPointer: string, context: ISchemaContext): boolean {
    const isOpenApi31 = context.spec.document.openapi.startsWith(openApi31Prefix);
    return (
      this.walk(schema, jsonPointer, {
        context,
        followedReferences: new Set<string>(),
        findAt: (node, at) => (isFileSchema(node, isOpenApi31) ? at : null),
      }) !== null
    );
  }

  /**
   * Walks a schema and every schema under it until `walk.findAt` finds one. A `$ref` is followed
   * once per walk, so a recursive schema ends; the keywords written beside a `$ref` (which 3.1
   * allows) are walked after the schema it names.
   *
   * @param node - the schema, or `undefined` or a boolean schema, which hold nothing.
   * @param jsonPointer - where it sits.
   * @param walk - what is looked for, and the `$ref`s followed so far.
   * @returns the pointer `findAt` gives, or `null` when nothing matches.
   */
  walk(
    node: OpenApiSchemaNode | undefined,
    jsonPointer: string,
    walk: IUploadSchemaWalk,
  ): string | null {
    if (node === undefined || typeof node === 'boolean') {
      return null;
    }
    const found = walk.findAt(node, jsonPointer) ?? this.walkReference(node, walk);
    return found ?? this.walkChildren(node, jsonPointer, walk);
  }

  /** Walks the schema a `$ref` names, unless this walk has followed that `$ref` already. */
  private walkReference(node: IOpenApiSchema, walk: IUploadSchemaWalk): string | null {
    const reference = node.$ref;
    if (reference === undefined || walk.followedReferences.has(reference)) {
      return null;
    }
    walk.followedReferences.add(reference);
    const target = this.schemaReferenceWalkService.findSchema(node, walk.context);
    return this.walk(
      target ?? undefined,
      this.schemaDiagnosticService.toSchemaPointer(reference),
      walk,
    );
  }

  /** Walks each child schema of a schema: its properties, compositions, items and extra keys. */
  private walkChildren(
    schema: IOpenApiSchema,
    jsonPointer: string,
    walk: IUploadSchemaWalk,
  ): string | null {
    const segments = this.specPointerService.parse(jsonPointer) ?? [];
    const { items, additionalProperties } = schema;
    const children: Array<Omit<ILocatedSchemaNode, 'fallbackName'>> = [
      ...Object.entries(schema.properties ?? {}).map(([name, node]) => ({
        node,
        location: ['properties', name],
      })),
      ...compositionKeys.flatMap((key) =>
        (schema[key] ?? []).map((node, index) => ({ node, location: [key, String(index)] })),
      ),
      ...(items === undefined ? [] : [{ node: items, location: ['items'] }]),
      ...(additionalProperties === undefined
        ? []
        : [{ node: additionalProperties, location: ['additionalProperties'] }]),
    ];
    for (const { node, location } of children) {
      const pointer = this.specPointerService.format([...segments, ...location]);
      const found = this.walk(node, pointer, walk);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
}
