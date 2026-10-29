import { existsSync, readFileSync } from 'node:fs';
import { sep } from 'node:path';

import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import type { OpenApiNormaliserService } from './openapi-normaliser.service.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecParserService } from './spec-parser.service.js';
import type { SpecValidationService } from './spec-validation.service.js';

/**
 * Reads one OpenAPI 3.0 or 3.1 spec file into a typed document that remembers where each node came
 * from.
 *
 * @remarks
 * A spec it cannot use is a fatal diagnostic at the best known position; a repeated key is an error
 * and loading carries on. References are neither followed nor checked here: the reference
 * resolver does that, when the SDK model asks.
 */
export class SpecLoaderService {
  /**
   * @param specParserService - parses the bytes and indexes positions.
   * @param specValidationService - accepts the version and the shape of the document.
   * @param openApiNormaliserService - puts the document into the one form later stages read.
   * @param specDiagnosticService - records the file-level findings.
   */
  constructor(
    private readonly specParserService: SpecParserService,
    private readonly specValidationService: SpecValidationService,
    private readonly openApiNormaliserService: OpenApiNormaliserService,
    private readonly specDiagnosticService: SpecDiagnosticService,
  ) {}

  /**
   * Loads one spec file.
   *
   * @param path - the spec file. Locations in diagnostics report it with `/` separators, whatever
   *   the operating system, so output does not depend on the machine (P3).
   * @param collector - receives every finding.
   * @returns the raw bytes, the typed document and the position index, or `null` when the document
   *   does not have the shape OpenAPI requires. Each such problem is an `OAS/NotValid` error in the
   *   collector, and the caller stops before building the SDK model (ruling R28, as config R12).
   * @throws PipelineStoppedException when the file is missing or cannot be read (a directory, no
   *   permission), is not well-formed YAML or JSON, or is not OpenAPI 3.0.x or 3.1.x.
   */
  load(path: string, collector: DiagnosticCollector): ISpecDocument | null {
    const file = path.split(sep).join('/');
    if (!existsSync(path)) {
      this.specDiagnosticService.raiseFatal(
        collector,
        null,
        `The spec file ${file} does not exist.`,
      );
    }
    const rawBytes = this.readSpecFile(path, file, collector);
    const { data, positions } = this.specParserService.parse(file, rawBytes, collector);
    const openapiVersion = this.specValidationService.requireSupportedVersion(
      data,
      positions,
      collector,
    );
    const document = this.specValidationService.validateDocument(data, positions, collector);
    if (document === null) {
      return null;
    }
    return {
      path,
      rawBytes,
      document: this.openApiNormaliserService.normalise(document),
      positions,
      openapiVersion,
    };
  }

  /**
   * Reads the spec's bytes, turning a file-system refusal into the spec's Fatal, because the path
   * is the user's input, not a stainlex fault.
   *
   * @param path - the spec file.
   * @param file - the same path with `/` separators, for the message.
   * @param collector - receives the Fatal.
   * @returns the raw bytes.
   * @throws PipelineStoppedException when the operating system refuses the read.
   */
  private readSpecFile(path: string, file: string, collector: DiagnosticCollector): Uint8Array {
    try {
      return readFileSync(path);
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)) {
        throw error;
      }
      return this.specDiagnosticService.raiseFatal(
        collector,
        null,
        `The spec file ${file} cannot be read: ${error.message}.`,
      );
    }
  }
}
