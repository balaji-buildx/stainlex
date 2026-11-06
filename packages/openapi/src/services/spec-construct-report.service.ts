import type { DiagnosticCollector, IDiagnosticLocation } from '@stainlex/diagnostics';

import { listForbiddenPropertySets } from '../constants/forbidden-property-set.constant.js';
import type { IConstructReportRun } from '../interfaces/i-construct-report-run.js';
import type { IOpenApiComponents } from '../interfaces/i-openapi-components.js';
import type { IOpenApiDocument } from '../interfaces/i-openapi-document.js';
import type { IOpenApiMediaType } from '../interfaces/i-openapi-media-type.js';
import type { IOpenApiOperation } from '../interfaces/i-openapi-operation.js';
import type { IOpenApiParameter } from '../interfaces/i-openapi-parameter.js';
import type { IOpenApiPathItem } from '../interfaces/i-openapi-path-item.js';
import type { IOpenApiSchema, OpenApiSchemaNode } from '../interfaces/i-openapi-schema.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/** The keys of a path item that hold an operation. */
const operationKeys = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
] as const;

/** The keys of a schema that hold a list of schemas. */
const schemaListKeys = ['allOf', 'anyOf', 'oneOf'] as const;

/**
 * Reports the schema constructs Stainless does not support, so a spec that uses them is told so
 * rather than silently generated differently.
 *
 * @remarks
 * Every schema node of the typed subset is visited once: component schemas, and the schemas of
 * parameters, request bodies and responses. A `$ref` is never followed, so a cycle ends where the
 * reference sits and a shared component is reported once, in the place it is defined. Each finding
 * is located through the position index, so it points at the file the node was written in.
 */
export class SpecConstructReportService {
  /**
   * @param specDiagnosticService - records the findings.
   * @param specPointerService - writes the pointer of each node visited and finds its position.
   */
  constructor(
    private readonly specDiagnosticService: SpecDiagnosticService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Raises `Unsupported/EmptyAdditionalProperties` for each `additionalProperties: {}`,
   * `Unsupported/PropertyNames` for each `propertyNames`, and `Unsupported/NotKeyword` for each
   * `not` that is not `{required: [...]}` (T6), all Warnings.
   *
   * @param document - the normalised document.
   * @param positions - where each node sits, for the findings' locations.
   * @param collector - receives the warnings.
   * @remarks
   * `additionalProperties: true` and a typed `additionalProperties` are supported and raise
   * nothing. Findings come in document order: paths first, then components.
   */
  reportUnsupportedConstructs(
    document: IOpenApiDocument,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): void {
    const run: IConstructReportRun = { positions, collector };
    for (const [path, pathItem] of Object.entries(document.paths ?? {})) {
      this.visitPathItem(run, ['paths', path], pathItem);
    }
    for (const [name, schema] of Object.entries(document.components?.schemas ?? {})) {
      this.visitSchema(run, ['components', 'schemas', name], schema);
    }
    this.visitComponentSections(run, document.components);
  }

  private visitComponentSections(
    run: IConstructReportRun,
    components: IOpenApiComponents | undefined,
  ): void {
    const { parameters, requestBodies, responses } = components ?? {};
    for (const [name, { schema }] of Object.entries(parameters ?? {})) {
      this.visitOptionalSchema(run, ['components', 'parameters', name, 'schema'], schema);
    }
    for (const [name, { content }] of Object.entries(requestBodies ?? {})) {
      this.visitContent(run, ['components', 'requestBodies', name, 'content'], content);
    }
    for (const [name, { content }] of Object.entries(responses ?? {})) {
      this.visitContent(run, ['components', 'responses', name, 'content'], content);
    }
  }

  private visitOptionalSchema(
    run: IConstructReportRun,
    segments: readonly string[],
    schema: IOpenApiSchema | undefined,
  ): void {
    if (schema !== undefined) {
      this.visitSchema(run, segments, schema);
    }
  }

  private visitPathItem(
    run: IConstructReportRun,
    segments: readonly string[],
    pathItem: IOpenApiPathItem,
  ): void {
    this.visitParameters(run, segments, pathItem.parameters);
    for (const key of operationKeys) {
      const operation = pathItem[key];
      if (operation !== undefined) {
        this.visitOperation(run, [...segments, key], operation);
      }
    }
  }

  private visitOperation(
    run: IConstructReportRun,
    segments: readonly string[],
    operation: IOpenApiOperation,
  ): void {
    this.visitParameters(run, segments, operation.parameters);
    this.visitContent(run, [...segments, 'requestBody', 'content'], operation.requestBody?.content);
    for (const [status, response] of Object.entries(operation.responses ?? {})) {
      this.visitContent(run, [...segments, 'responses', status, 'content'], response.content);
    }
  }

  private visitParameters(
    run: IConstructReportRun,
    segments: readonly string[],
    parameters: IOpenApiParameter[] | undefined,
  ): void {
    for (const [index, parameter] of (parameters ?? []).entries()) {
      if (parameter.schema !== undefined) {
        this.visitSchema(
          run,
          [...segments, 'parameters', String(index), 'schema'],
          parameter.schema,
        );
      }
    }
  }

  private visitContent(
    run: IConstructReportRun,
    segments: readonly string[],
    content: Record<string, IOpenApiMediaType> | undefined,
  ): void {
    for (const [mediaType, { schema }] of Object.entries(content ?? {})) {
      if (schema !== undefined) {
        this.visitSchema(run, [...segments, mediaType, 'schema'], schema);
      }
    }
  }

  private visitSchemaNode(
    run: IConstructReportRun,
    segments: readonly string[],
    node: OpenApiSchemaNode,
  ): void {
    if (typeof node !== 'boolean') {
      this.visitSchema(run, segments, node);
    }
  }

  private visitSchema(
    run: IConstructReportRun,
    segments: readonly string[],
    schema: IOpenApiSchema,
  ): void {
    this.reportOwnConstructs(run, segments, schema);
    this.visitChildren(run, segments, schema);
  }

  private reportOwnConstructs(
    run: IConstructReportRun,
    segments: readonly string[],
    { additionalProperties, propertyNames, not }: IOpenApiSchema,
  ): void {
    if (
      typeof additionalProperties === 'object' &&
      Object.keys(additionalProperties).length === 0
    ) {
      this.specDiagnosticService.reportEmptyAdditionalProperties(
        run.collector,
        this.locate(run, [...segments, 'additionalProperties']),
      );
    }
    if (propertyNames !== undefined) {
      this.specDiagnosticService.reportPropertyNames(
        run.collector,
        this.locate(run, [...segments, 'propertyNames']),
      );
    }
    if (not !== undefined && listForbiddenPropertySets(not).length === 0) {
      this.specDiagnosticService.reportNotKeyword(
        run.collector,
        this.locate(run, [...segments, 'not']),
      );
    }
  }

  private visitChildren(
    run: IConstructReportRun,
    segments: readonly string[],
    schema: IOpenApiSchema,
  ): void {
    const { additionalProperties, properties, items } = schema;
    for (const [name, child] of Object.entries(properties ?? {})) {
      this.visitSchemaNode(run, [...segments, 'properties', name], child);
    }
    if (items !== undefined) {
      this.visitSchemaNode(run, [...segments, 'items'], items);
    }
    if (additionalProperties !== undefined) {
      this.visitSchemaNode(run, [...segments, 'additionalProperties'], additionalProperties);
    }
    for (const key of schemaListKeys) {
      for (const [index, child] of (schema[key] ?? []).entries()) {
        this.visitSchemaNode(run, [...segments, key, String(index)], child);
      }
    }
  }

  private locate(run: IConstructReportRun, segments: readonly string[]): IDiagnosticLocation {
    return this.specPointerService.locateNode(
      run.positions,
      this.specPointerService.format(segments),
    );
  }
}
