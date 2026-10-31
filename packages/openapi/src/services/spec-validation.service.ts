import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { Ajv, ErrorObject, ValidateFunction } from 'ajv';

import { supportedOpenapiVersion, swaggerTwoVersion } from '../constants/spec-version.constant.js';
import type { IOpenApiDocument } from '../interfaces/i-openapi-document.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';
import type { IVersionProbe } from '../interfaces/i-version-probe.js';
import { openApiDocumentSchema, versionProbeSchema } from '../schemas/openapi-document.schema.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/** Ajv keywords whose errors only summarise the errors of their branches, so they say nothing new. */
const summaryKeywords: readonly string[] = ['if', 'anyOf', 'oneOf'];

/**
 * Decides whether a parsed spec is a version stainlex reads and is shaped like the typed subset.
 *
 * @remarks
 * Two different failures, two different severities (ruling R25). A document that is not Swagger 2.0
 * or OpenAPI 3.0.x or 3.1.x cannot be read at all, so it is fatal. A document of a supported version whose
 * nodes have the wrong shape is `OAS/NotValid`, an error per problem, so the user sees them all.
 * A missing `info.version` alone is `OAS/NotValid` at Warning severity, and the spec is used (D28).
 */
export class SpecValidationService {
  private readonly validateVersionProbe: ValidateFunction<IVersionProbe>;

  private readonly validateOpenApiDocument: ValidateFunction<IOpenApiDocument>;

  /**
   * @param ajv - the shared Ajv instance. It must allow union types and report all errors.
   * @param specDiagnosticService - records the findings.
   * @param specPointerService - finds the position a finding points at.
   */
  constructor(
    ajv: Ajv,
    private readonly specDiagnosticService: SpecDiagnosticService,
    private readonly specPointerService: SpecPointerService,
  ) {
    this.validateVersionProbe = ajv.compile<IVersionProbe>(versionProbeSchema);
    this.validateOpenApiDocument = ajv.compile<IOpenApiDocument>(openApiDocumentSchema);
  }

  /**
   * Reads the version fields and accepts only Swagger 2.0 and OpenAPI 3.0.x and 3.1.x.
   *
   * @param data - the parsed spec.
   * @param positions - where each node sits, for the finding's location.
   * @param collector - receives the fatal finding.
   * @returns the spec's major.minor version. `2.0` is upgraded before anything else reads it.
   * @throws PipelineStoppedException when the spec is not a mapping, names no version, is Swagger
   *   1.x, or is any other version.
   */
  requireSupportedVersion(
    data: unknown,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): '2.0' | '3.0' | '3.1' {
    if (!this.validateVersionProbe(data)) {
      return this.rejectUnreadableProbe(positions, collector);
    }
    const { openapi, swagger, swaggerVersion } = data;
    if (openapi === undefined) {
      return this.acceptSwagger(swagger, swaggerVersion, positions, collector);
    }
    return this.parseOpenapiVersion(openapi, positions, collector);
  }

  /**
   * Narrows the parsed spec to the typed subset.
   *
   * @param data - the parsed spec, whose version has already been accepted.
   * @param positions - where each node sits, for the findings' locations.
   * @param collector - receives one `OAS/NotValid` error per problem, or the one `OAS/NotValid`
   *   warning for a missing `info.version`.
   * @returns the same object, typed, or `null` when any node is missing or has the wrong type.
   * @remarks
   * Ajv reports every problem (`allErrors`). Errors that only summarise their branches (`if`,
   * `anyOf`) are dropped, and identical ones are reported once, so each finding says one thing at
   * one node.
   *
   * A missing `info.version` does not fail the narrowing (D28). It is reported as a Warning only
   * when the document otherwise validates: when it does not, the run stops on the errors anyway, and
   * the warning would add nothing the user can act on first.
   */
  validateDocument(
    data: unknown,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): IOpenApiDocument | null {
    if (this.validateOpenApiDocument(data)) {
      if (data.info.version === undefined) {
        this.specDiagnosticService.reportMissingInfoVersion(
          collector,
          this.specPointerService.locateNearest(positions, '/info'),
        );
      }
      return data;
    }
    const messagesByKey = new Map<string, { jsonPointer: string; message: string }>();
    for (const error of this.validateOpenApiDocument.errors ?? []) {
      if (!summaryKeywords.includes(error.keyword)) {
        const where = error.instancePath === '' ? 'the document root' : error.instancePath;
        const message = `The spec is not valid OpenAPI at ${where}: ${this.describeError(error)}.`;
        messagesByKey.set(message, { jsonPointer: error.instancePath, message });
      }
    }
    for (const { jsonPointer, message } of messagesByKey.values()) {
      this.specDiagnosticService.reportNotValid(
        collector,
        this.specPointerService.locateNearest(positions, jsonPointer),
        message,
      );
    }
    return null;
  }

  private parseOpenapiVersion(
    openapi: string | number,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): '3.0' | '3.1' {
    const minor = supportedOpenapiVersion.exec(String(openapi))?.[1];
    if (typeof openapi !== 'string' || minor === undefined) {
      return this.rejectUnreadable(
        collector,
        positions,
        '/openapi',
        `The openapi version ${JSON.stringify(openapi)} is not supported: stainlex reads OpenAPI 3.0.x and 3.1.x, written as a quoted string such as "3.0.3".`,
      );
    }
    return minor === '0' ? '3.0' : '3.1';
  }

  private rejectUnreadableProbe(
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): never {
    const [firstError] = this.validateVersionProbe.errors ?? [];
    return this.rejectUnreadable(
      collector,
      positions,
      firstError?.instancePath ?? '',
      `The spec is not an OpenAPI document: ${firstError === undefined ? 'it is unreadable' : this.describeError(firstError)}.`,
    );
  }

  private acceptSwagger(
    swagger: string | number | undefined,
    swaggerVersion: string | number | undefined,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): '2.0' {
    if (swagger !== undefined && swaggerTwoVersion.test(String(swagger))) {
      return '2.0';
    }
    if (swagger !== undefined) {
      return this.rejectUnreadable(
        collector,
        positions,
        '/swagger',
        `The swagger version ${JSON.stringify(swagger)} is not supported: stainlex reads Swagger 2.0 and OpenAPI 3.0.x and 3.1.x.`,
      );
    }
    if (swaggerVersion !== undefined) {
      return this.rejectUnreadable(
        collector,
        positions,
        '/swaggerVersion',
        `Swagger 1.x documents (swaggerVersion ${JSON.stringify(swaggerVersion)}) are not supported: stainlex reads Swagger 2.0 and OpenAPI 3.0.x and 3.1.x.`,
      );
    }
    return this.rejectUnreadable(
      collector,
      positions,
      '',
      'The spec has neither an openapi nor a swagger field, so its format is unknown.',
    );
  }

  /**
   * Words one Ajv error. A `type` error names every accepted type, where Ajv joins them with a
   * comma.
   */
  private describeError(error: ErrorObject): string {
    if (error.keyword === 'type') {
      return `must be ${String(error.params.type).replaceAll(',', ' or ')}`;
    }
    return error.message ?? 'is invalid';
  }

  private rejectUnreadable(
    collector: DiagnosticCollector,
    positions: IPointerPositionIndex,
    jsonPointer: string,
    message: string,
  ): never {
    return this.specDiagnosticService.raiseFatal(
      collector,
      this.specPointerService.locateNearest(positions, jsonPointer),
      message,
    );
  }
}
