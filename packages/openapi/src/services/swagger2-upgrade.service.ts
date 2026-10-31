import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { OpenAPIV2 } from 'openapi-types';
import { convertObj, S2OError } from 'swagger2openapi';

import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { IPointerPositionIndex } from '../interfaces/i-pointer-position-index.js';
import type { ISwagger2ConvertOptions } from '../interfaces/i-swagger2-convert-options.js';
import type { ReferenceTargetService } from './reference-target.service.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';
import type { Swagger2PointerMapService } from './swagger2-pointer-map.service.js';

/**
 * Upgrades a Swagger 2.0 spec to OpenAPI 3.0 in memory, keeping every node's source location in the
 * user's own Swagger file (F1).
 *
 * @remarks
 * The converter runs with `resolve: false`, so it reads no file and fetches no URL (P8): a `$ref` to
 * another file stays as written. `patch: true` lets it repair the small faults real Swagger files
 * have, and `warnOnly: false` makes any other fault an error rather than a note inside the output.
 * The file on disk is never rewritten.
 *
 * The converter keeps module-level state, so concurrent upgrades in one process are unsupported.
 */
export class Swagger2UpgradeService {
  /**
   * @param swagger2PointerMapService - says where each upgraded node was written.
   * @param specDiagnosticService - records the upgrade note and a failed upgrade.
   * @param specPointerService - finds the position of the `swagger` field.
   * @param referenceTargetService - narrows the converter's output to plain JSON.
   */
  constructor(
    private readonly swagger2PointerMapService: Swagger2PointerMapService,
    private readonly specDiagnosticService: SpecDiagnosticService,
    private readonly specPointerService: SpecPointerService,
    private readonly referenceTargetService: ReferenceTargetService,
  ) {}

  /**
   * Upgrades one Swagger 2.0 root.
   *
   * @param root - the Swagger document with its single origin, its file and that file's positions.
   * @param collector - receives the one `OAS/Swagger2Upgraded` note.
   * @returns the OpenAPI 3.0 document, with origins that map its moved nodes back to the Swagger
   *   file, and the same source files and positions.
   * @throws PipelineStoppedException when the converter cannot upgrade the document.
   * @throws Error when `root` has no whole-document origin, which is a caller fault.
   */
  async upgrade(root: IBundledSpec, collector: DiagnosticCollector): Promise<IBundledSpec> {
    const rootOrigin = root.origins.find(({ pointerPrefix }) => pointerPrefix === '');
    const positions = rootOrigin && root.positionsByFile.get(rootOrigin.file);
    if (rootOrigin === undefined || positions === undefined) {
      throw new Error('the Swagger 2 upgrade needs a root with a whole-document origin');
    }
    const data = await this.convert(root.data, positions, collector);
    this.specDiagnosticService.reportSwagger2Upgraded(
      collector,
      this.specPointerService.locateNearest(positions, '/swagger'),
    );
    return {
      data,
      origins: this.swagger2PointerMapService.toOrigins(root.data, rootOrigin.file),
      sourceFiles: root.sourceFiles,
      positionsByFile: root.positionsByFile,
    };
  }

  /**
   * Runs the converter and narrows its output to plain JSON.
   *
   * @param swagger - the Swagger document. The converter checks it itself and rejects what is not
   *   Swagger 2, so it is handed over as the converter's own document type.
   * @param positions - the Swagger file's positions, for a failure's location.
   * @param collector - receives the Fatal when the converter rejects the document.
   * @returns the OpenAPI 3.0 document.
   * @throws PipelineStoppedException when the converter rejects the document.
   */
  private async convert(
    swagger: IJsonObject,
    positions: IPointerPositionIndex,
    collector: DiagnosticCollector,
  ): Promise<IJsonObject> {
    const options: ISwagger2ConvertOptions = { patch: true, warnOnly: false, resolve: false };
    try {
      const { openapi } = await convertObj(swagger as unknown as OpenAPIV2.Document, options);
      if (!this.referenceTargetService.isJsonValue(openapi) || !this.isJsonObject(openapi)) {
        throw new Error('the Swagger 2 converter produced a value JSON cannot hold');
      }
      return openapi;
    } catch (error) {
      if (!(error instanceof S2OError)) {
        throw error;
      }
      return this.specDiagnosticService.raiseFatal(
        collector,
        this.specPointerService.locateNearest(positions, ''),
        `The Swagger 2 spec cannot be upgraded to OpenAPI 3.0: ${error.message}.`,
      );
    }
  }

  private isJsonObject(value: JsonValue): value is IJsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
