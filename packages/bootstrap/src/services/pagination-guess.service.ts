import type {
  IOpenApiDocument,
  IOpenApiParameter,
  IOpenApiSchema,
  OpenApiSchemaNode,
} from '@stainlex/openapi';

import {
  initCommonPaginationRows,
  initItemsRow,
  initPaginationMatchers,
} from '../constants/init-pagination-matchers.constant.js';
import type { IGuessedPaginationScheme } from '../interfaces/i-guessed-pagination-scheme.js';
import type { IMethodGuess } from '../interfaces/i-method-guess.js';
import type { INamedMethod } from '../interfaces/i-named-method.js';
import type { INamedResource } from '../interfaces/i-named-resource.js';
import type { IPaginationCandidate } from '../interfaces/i-pagination-candidate.js';
import type { IPaginationDocumentContext } from '../interfaces/i-pagination-document-context.js';
import type { IPaginationFieldGuess } from '../interfaces/i-pagination-field-guess.js';
import type { IPaginationGuess } from '../interfaces/i-pagination-guess.js';
import type { IPaginationMatcherRow } from '../interfaces/i-pagination-matcher-row.js';
import type { IPaginationShape } from '../interfaces/i-pagination-shape.js';
import type { ResponseSchemaService } from './response-schema.service.js';
import type { SchemaReferenceService } from './schema-reference.service.js';

/** The only method name `init` pages (F9: "for `list` methods"). */
const listMethodName = 'list';

/**
 * Matches the `list` methods of a guessed resource tree to pagination schemes (F9 "Pagination").
 */
export class PaginationGuessService {
  public constructor(
    private readonly schemaReferenceService: SchemaReferenceService,
    private readonly responseSchemaService: ResponseSchemaService,
  ) {}

  /**
   * Matches each resource's `list` method to a page type and proposes one named scheme per distinct
   * shape, with its purposes filled in. A list that fits no type gets no scheme and is returned in
   * `unmatchedMethodPaths`. `init` raises nothing for it itself: the emitter (task 609) writes
   * `paginated: true` on each such method, so F13's pass raises `Method/PaginatedWithoutMatchingScheme`
   * for it and nothing is dropped silently. `fake_page` is never proposed.
   *
   * The matcher table is stainlex's own, because Stainless published none: it lives in
   * `initPaginationMatchers`, and every detail here is a stainlex choice, not Stainless behaviour (F9
   * note, 2026-11-11):
   * - Only a `get` method named `list` is matched, in a resource at any depth or at the top level (its
   *   path is then just `list`).
   * - A request parameter is a query parameter of the operation or its path item, a local
   *   `components.parameters` `$ref` followed one level. The response is the first three-digit `2xx`
   *   response's body schema, a `$ref` followed one level; its direct properties are the fields.
   *   A response that is itself an array has no fields, so it stays unmatched.
   * - A field counts when its name is one of a row's names and its JSON type is one of the row's
   *   types; the first name in the row's order wins. `cursor_item_id` is read on the items array's item.
   * - Types are tried in the table's order and the first whose required rows all match wins.
   * - Two lists share a scheme when their type and every field name, type and purpose agree. A scheme is
   *   named `<type>_page`, then `_2`, `_3` for another shape of that type, in walk order.
   *
   * @param document - the typed spec the OpenAPI loader returned.
   * @param methods - the resource tree with its methods named.
   * @returns the schemes and the unmatched lists. Two runs over the same spec give the same result.
   */
  public guessPagination(document: IOpenApiDocument, methods: IMethodGuess): IPaginationGuess {
    const context = this.buildContext(document);
    const schemes: IGuessedPaginationScheme[] = [];
    const unmatchedMethodPaths: string[] = [];
    const candidates = [
      ...this.listCandidates(methods.topLevelMethods, ''),
      ...this.listResourceCandidates(methods.resources, ''),
    ];
    for (const candidate of candidates) {
      const shape = this.matchShape(candidate, context);
      if (shape === null) {
        unmatchedMethodPaths.push(candidate.methodPath);
      } else {
        this.addToScheme(schemes, shape, candidate.methodPath);
      }
    }
    return { schemes, unmatchedMethodPaths };
  }

  /** Collects the component maps references are looked up in. */
  private buildContext(document: IOpenApiDocument): IPaginationDocumentContext {
    const { schemas = {}, parameters = {}, responses = {} } = document.components ?? {};
    return {
      document,
      componentSchemas: schemas,
      componentParameters: parameters,
      componentResponses: responses,
    };
  }

  /** Lists the `get` methods named `list` among `methods`, each path prefixed by `resourcePath`. */
  private listCandidates(methods: INamedMethod[], resourcePath: string): IPaginationCandidate[] {
    return methods
      .filter(({ name, operation }) => name === listMethodName && operation.method === 'get')
      .map(({ name, operation }) => ({
        methodPath: resourcePath === '' ? name : `${resourcePath}.${name}`,
        operation,
      }));
  }

  /** Lists the candidates of each resource, subresources after their parent. */
  private listResourceCandidates(
    resources: INamedResource[],
    parentPath: string,
  ): IPaginationCandidate[] {
    return resources.flatMap((resource) => {
      const resourcePath = parentPath === '' ? resource.name : `${parentPath}.${resource.name}`;
      return [
        ...this.listCandidates(resource.methods, resourcePath),
        ...this.listResourceCandidates(resource.subresources, resourcePath),
      ];
    });
  }

  /** Puts the method in the scheme of its shape, proposing a new scheme when none has that shape. */
  private addToScheme(
    schemes: IGuessedPaginationScheme[],
    shape: IPaginationShape,
    methodPath: string,
  ): void {
    const shapeKey = JSON.stringify([shape.kind, shape.request, shape.response]);
    const existing = schemes.find(
      ({ type, request, response }) => JSON.stringify([type, request, response]) === shapeKey,
    );
    if (existing !== undefined) {
      existing.methodPaths.push(methodPath);
      return;
    }
    const sameKindCount = schemes.filter(({ type }) => type === shape.kind).length;
    const baseName = `${shape.kind}_page`;
    schemes.push({
      name: sameKindCount === 0 ? baseName : `${baseName}_${sameKindCount + 1}`,
      type: shape.kind,
      request: shape.request,
      response: shape.response,
      methodPaths: [methodPath],
    });
  }

  /** The first page type in the table whose required rows the method's parameters and response fit. */
  private matchShape(
    candidate: IPaginationCandidate,
    context: IPaginationDocumentContext,
  ): IPaginationShape | null {
    const parameters = this.readQueryParameters(candidate, context);
    const fields = this.readResponseFields(candidate, context);
    const itemFields = this.readItemFields(fields, context);
    for (const matcher of initPaginationMatchers) {
      const request = this.matchRows(matcher.requestRows, parameters, parameters, context);
      const response = this.matchRows(
        [...initCommonPaginationRows, ...matcher.responseRows],
        fields,
        itemFields,
        context,
      );
      if (request !== null && response !== null) {
        return { kind: matcher.kind, request, response };
      }
    }
    return null;
  }

  /** The schemas of the query parameters by name; the operation's own win over its path item's. */
  private readQueryParameters(
    candidate: IPaginationCandidate,
    context: IPaginationDocumentContext,
  ): Map<string, OpenApiSchemaNode> {
    const { path, operation } = candidate.operation;
    const declared = [
      ...(context.document.paths?.[path]?.parameters ?? []),
      ...(operation.parameters ?? []),
    ];
    const parameters = new Map<string, OpenApiSchemaNode>();
    for (const declaration of declared) {
      const parameter = this.followParameterReference(declaration, context);
      if (parameter !== undefined) {
        this.addQueryParameter(parameters, parameter);
      }
    }
    return parameters;
  }

  /** Adds a query parameter that has a name and a schema; any other is skipped. */
  private addQueryParameter(
    parameters: Map<string, OpenApiSchemaNode>,
    { in: location, name, schema }: IOpenApiParameter,
  ): void {
    if (location === 'query' && name !== undefined && schema !== undefined) {
      parameters.set(name, schema);
    }
  }

  /** The parameter itself, or the `components.parameters` entry a local `$ref` names (one hop only). */
  private followParameterReference(
    parameter: IOpenApiParameter,
    context: IPaginationDocumentContext,
  ): IOpenApiParameter | undefined {
    const name =
      parameter.$ref === undefined
        ? null
        : this.schemaReferenceService.parseComponentName(parameter.$ref, 'parameters');
    if (name === null) {
      return parameter;
    }
    return Object.hasOwn(context.componentParameters, name)
      ? context.componentParameters[name]
      : undefined;
  }

  /** The direct properties of the first success response's body schema, by name. */
  private readResponseFields(
    candidate: IPaginationCandidate,
    context: IPaginationDocumentContext,
  ): Map<string, OpenApiSchemaNode> {
    const [body] = this.responseSchemaService.listSuccessSchemas(
      candidate.operation.operation,
      context.componentResponses,
    );
    const properties = this.resolveSchema(body, context)?.properties ?? {};
    return new Map(Object.entries(properties));
  }

  /** The direct properties of the item of the first array field an items name finds, by name. */
  private readItemFields(
    fields: ReadonlyMap<string, OpenApiSchemaNode>,
    context: IPaginationDocumentContext,
  ): Map<string, OpenApiSchemaNode> {
    const [itemsField] = this.matchRows([initItemsRow], fields, fields, context) ?? [];
    const itemsSchema = this.resolveSchema(fields.get(itemsField?.name ?? ''), context);
    const properties = this.resolveSchema(itemsSchema?.items, context)?.properties ?? {};
    return new Map(Object.entries(properties));
  }

  /**
   * Finds each row's field, in row order.
   *
   * @returns the fields found, or `null` when a required row has none.
   */
  private matchRows(
    rows: readonly IPaginationMatcherRow[],
    fields: ReadonlyMap<string, OpenApiSchemaNode>,
    itemFields: ReadonlyMap<string, OpenApiSchemaNode>,
    context: IPaginationDocumentContext,
  ): IPaginationFieldGuess[] | null {
    const matched: IPaginationFieldGuess[] = [];
    for (const row of rows) {
      const source = row.isItemField ? itemFields : fields;
      const field = this.findField(row, source, context);
      if (field !== null) {
        matched.push(field);
      } else if (row.isRequired) {
        return null;
      }
    }
    return matched;
  }

  /** The first of the row's names that is in `source` with one of the row's JSON types. */
  private findField(
    row: IPaginationMatcherRow,
    source: ReadonlyMap<string, OpenApiSchemaNode>,
    context: IPaginationDocumentContext,
  ): IPaginationFieldGuess | null {
    for (const name of row.names) {
      const types = [this.resolveSchema(source.get(name), context)?.type ?? []].flat();
      const schemaType = types.find((type) => row.schemaTypes.includes(type));
      if (schemaType !== undefined) {
        return { name, schemaType, purpose: row.purpose, isItemField: row.isItemField };
      }
    }
    return null;
  }

  /** The schema, or the component a local `$ref` names (one hop only); `undefined` for a boolean schema. */
  private resolveSchema(
    node: OpenApiSchemaNode | undefined,
    context: IPaginationDocumentContext,
  ): IOpenApiSchema | undefined {
    if (node === undefined || typeof node === 'boolean') {
      return undefined;
    }
    const name =
      node.$ref === undefined ? null : this.schemaReferenceService.parseComponentName(node.$ref);
    if (name === null) {
      return node;
    }
    return Object.hasOwn(context.componentSchemas, name)
      ? context.componentSchemas[name]
      : undefined;
  }
}
