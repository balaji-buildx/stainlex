import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { Ajv, ErrorObject, ValidateFunction } from 'ajv';

import { supportedOpenapiVersion, swaggerTwoVersion } from '../constants/spec-version.constant.js';
import type { IOpenApiDocument } from '../interfaces/i-openapi-document.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';
import type { IVersionProbe } from '../interfaces/i-version-probe.js';
import { openApiDocumentSchema, versionProbeSchema } from '../schemas/openapi-document.schema.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Decides whether a parsed spec is a version stainlex reads and is shaped like the typed subset.
 *
 * @remarks
 * Every rejection is fatal and carries the best position known, because M0 catalogues no softer
 * code for structurally invalid OpenAPI (`OAS/NotValid` lands with the rest of F1).
 */
export class SpecValidationService {
  private readonly validateVersionProbe: ValidateFunction<IVersionProbe>;

  private readonly validateDocument: ValidateFunction<IOpenApiDocument>;

  /**
   * @param ajv - the shared Ajv instance. It must allow union types.
   * @param specDiagnosticService - records the fatal findings.
   * @param specPointerService - finds the position a finding points at.
   */
  constructor(
    ajv: Ajv,
    private readonly specDiagnosticService: SpecDiagnosticService,
    private readonly specPointerService: SpecPointerService,
  ) {
    this.validateVersionProbe = ajv.compile<IVersionProbe>(versionProbeSchema);
    this.validateDocument = ajv.compile<IOpenApiDocument>(openApiDocumentSchema);
  }

  /**
   * Reads the version fields and accepts only OpenAPI 3.0.x and 3.1.x.
   *
   * @param data - the parsed spec.
   * @param positions - where each node sits, for the finding's location.
   * @param collector - receives the fatal finding.
   * @returns the spec's major.minor version.
   * @throws PipelineStoppedException when the spec is not a mapping, names no version, is Swagger 2
   *   (told apart so the user is pointed at M1), or is any other version.
   */
  requireSupportedVersion(
    data: unknown,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): '3.0' | '3.1' {
    if (!this.validateVersionProbe(data)) {
      return this.rejectStructure(this.validateVersionProbe.errors, positions, collector);
    }
    const { openapi, swagger } = data;
    if (openapi === undefined) {
      return this.rejectMissingOpenapi(swagger, positions, collector);
    }
    const minor = supportedOpenapiVersion.exec(String(openapi))?.[1];
    if (typeof openapi !== 'string' || minor === undefined) {
      return this.reject(
        collector,
        positions,
        '/openapi',
        `The openapi version ${JSON.stringify(openapi)} is not supported: stainlex reads OpenAPI 3.0.x and 3.1.x, written as a quoted string such as "3.0.3".`,
      );
    }
    return minor === '0' ? '3.0' : '3.1';
  }

  /**
   * Narrows the parsed spec to the typed subset.
   *
   * @param data - the parsed spec, whose version has already been accepted.
   * @param positions - where each node sits, for the finding's location.
   * @param collector - receives the fatal finding.
   * @returns the same object, typed.
   * @throws PipelineStoppedException at the first node that is missing or has the wrong type.
   */
  requireTypedDocument(
    data: unknown,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): IOpenApiDocument {
    if (!this.validateDocument(data)) {
      return this.rejectStructure(this.validateDocument.errors, positions, collector);
    }
    return data;
  }

  private rejectMissingOpenapi(
    swagger: string | number | undefined,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): never {
    if (swagger === undefined) {
      return this.reject(
        collector,
        positions,
        '',
        'The spec has neither an openapi nor a swagger field, so its format is unknown.',
      );
    }
    const message = swaggerTwoVersion.test(String(swagger))
      ? 'Swagger 2 documents are not supported yet: Swagger 2 support lands in M1. Convert the spec to OpenAPI 3.0 for now.'
      : `The swagger version ${JSON.stringify(swagger)} is not supported: stainlex reads OpenAPI 3.0.x and 3.1.x.`;
    return this.reject(collector, positions, '/swagger', message);
  }

  private rejectStructure(
    errors: ErrorObject[] | null | undefined,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): never {
    const [firstError] = errors ?? [];
    const jsonPointer = firstError?.instancePath ?? '';
    const where = jsonPointer === '' ? 'the document root' : jsonPointer;
    return this.reject(
      collector,
      positions,
      jsonPointer,
      `The spec is not structurally valid OpenAPI: ${where} ${firstError?.message ?? 'is invalid'}.`,
    );
  }

  private reject(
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
