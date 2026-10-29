import { existsSync, readFileSync } from 'node:fs';
import { sep } from 'node:path';

import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import type { SchemaNormaliserService } from './schema-normaliser.service.js';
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
   * @param schemaNormaliserService - rewrites 3.1 nullable types into the 3.0 form.
   * @param specDiagnosticService - records the file-level findings.
   */
  constructor(
    private readonly specParserService: SpecParserService,
    private readonly specValidationService: SpecValidationService,
    private readonly schemaNormaliserService: SchemaNormaliserService,
    private readonly specDiagnosticService: SpecDiagnosticService,
  ) {}

  /**
   * Loads one spec file.
   *
   * @param path - the spec file. Locations in diagnostics report it with `/` separators, whatever
   *   the operating system, so output does not depend on the machine (P3).
   * @param collector - receives every finding.
   * @returns the raw bytes, the typed document and the position index.
   * @throws PipelineStoppedException when the file is missing, is not well-formed YAML or JSON, is
   *   not a supported OpenAPI version or does not have the shape OpenAPI requires.
   */
  load(path: string, collector: DiagnosticCollector): ISpecDocument {
    const file = path.split(sep).join('/');
    if (!existsSync(path)) {
      this.specDiagnosticService.raiseFatal(
        collector,
        null,
        `The spec file ${file} does not exist.`,
      );
    }
    const rawBytes = readFileSync(path);
    const { data, positions } = this.specParserService.parse(file, rawBytes, collector);
    const openapiVersion = this.specValidationService.requireSupportedVersion(
      data,
      positions,
      collector,
    );
    const document = this.specValidationService.requireTypedDocument(data, positions, collector);
    return {
      path,
      rawBytes,
      document:
        openapiVersion === '3.1'
          ? this.schemaNormaliserService.normaliseNullableTypes(document)
          : document,
      positions,
      openapiVersion,
    };
  }
}
