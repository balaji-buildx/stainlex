import {
  type IOpenApiMediaType,
  type IOpenApiOperation,
  type IOpenApiParameter,
  type IOpenApiPathItem,
  type IOpenApiSchema,
  type OpenApiSchemaNode,
  pathItemMethods,
  type SpecPointerService,
} from '@stainlex/openapi';

/** The pointer segments of a component schema reference: `components`, `schemas`, the name. */
const componentSchemaSegmentCount = 3;

/**
 * Lists the component schemas a spec node references, one entry per `$ref` location, so a count of
 * the entries is a count of JSON-pointer locations (F9 "Models").
 *
 * @remarks
 * Works on the typed document the OpenAPI loader returned: a `$ref` there is still a string, so the
 * walk is finite, and the loader has already bundled file and remote references. The reference is
 * read with the loader's own pointer service, so escaping and percent-decoding match the resolver.
 */
export class SchemaReferenceService {
  public constructor(private readonly specPointerService: SpecPointerService) {}

  /**
   * Reads the component schema name out of a `$ref`.
   *
   * @param reference - a `$ref` value, for example `#/components/schemas/Account`.
   * @returns the component name (`Account`), or `null` when the reference is not exactly a local
   *   component schema (another section, a nested pointer, another document, an undecodable fragment).
   */
  public parseComponentName(reference: string): string | null {
    const segments = this.parseLocalFragment(reference);
    const isComponentSchema =
      segments.length === componentSchemaSegmentCount &&
      segments[0] === 'components' &&
      segments[1] === 'schemas';
    return isComponentSchema ? (segments[2] ?? null) : null;
  }

  /**
   * Lists the component schemas a path item references: its shared parameters and every operation.
   *
   * @param pathItem - one entry of `paths`.
   * @returns one component name per `$ref` location.
   */
  public listPathItemReferences(pathItem: IOpenApiPathItem): string[] {
    return [
      ...(pathItem.parameters ?? []).flatMap((parameter) =>
        this.listParameterReferences(parameter),
      ),
      ...pathItemMethods.flatMap((method) => {
        const operation = pathItem[method];
        return operation === undefined ? [] : this.listOperationReferences(operation);
      }),
    ];
  }

  /**
   * Lists the component schemas an operation references: parameters, request body and responses.
   *
   * @param operation - one operation.
   * @returns one component name per `$ref` location.
   */
  public listOperationReferences(operation: IOpenApiOperation): string[] {
    return [
      ...(operation.parameters ?? []).flatMap((parameter) =>
        this.listParameterReferences(parameter),
      ),
      ...this.listContentReferences(operation.requestBody?.content),
      ...Object.values(operation.responses ?? {}).flatMap((response) =>
        this.listContentReferences(response.content),
      ),
    ];
  }

  /**
   * Lists the component schemas a schema references, itself and everything nested in it.
   *
   * @param schema - a schema, typically a component's.
   * @returns one component name per `$ref` location, the schema's own `$ref` included.
   */
  public listSchemaReferences(schema: OpenApiSchemaNode | undefined): string[] {
    return this.walkSchema(schema, new Set());
  }

  /** The pointer segments of a local `$ref`; empty when it is not local or does not decode. */
  private parseLocalFragment(reference: string): readonly string[] {
    if (!reference.startsWith('#')) {
      return [];
    }
    try {
      return this.specPointerService.parse(decodeURIComponent(reference.slice(1))) ?? [];
    } catch {
      return [];
    }
  }

  private listParameterReferences(parameter: IOpenApiParameter): string[] {
    return [
      ...this.listSchemaReferences(parameter.schema),
      ...this.listContentReferences(parameter.content),
    ];
  }

  private listContentReferences(content: Record<string, IOpenApiMediaType> | undefined): string[] {
    return Object.values(content ?? {}).flatMap((mediaType) =>
      this.listSchemaReferences(mediaType.schema),
    );
  }

  /** Walks one schema; `ancestors` stops a cyclic YAML alias from recursing forever. */
  private walkSchema(
    node: OpenApiSchemaNode | undefined,
    ancestors: ReadonlySet<IOpenApiSchema>,
  ): string[] {
    if (typeof node !== 'object' || ancestors.has(node)) {
      return [];
    }
    const name = node.$ref === undefined ? null : this.parseComponentName(node.$ref);
    const below = new Set(ancestors).add(node);
    return [
      ...(name === null ? [] : [name]),
      ...this.listChildSchemas(node).flatMap((child) => this.walkSchema(child, below)),
    ];
  }

  /** The schemas nested directly in a schema. `propertyNames` is unsupported and not read. */
  private listChildSchemas(schema: IOpenApiSchema): Array<OpenApiSchemaNode | undefined> {
    return [
      schema.items,
      schema.additionalProperties,
      schema.not,
      ...Object.values(schema.properties ?? {}),
      ...(schema.allOf ?? []),
      ...(schema.anyOf ?? []),
      ...(schema.oneOf ?? []),
    ];
  }
}
