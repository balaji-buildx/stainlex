import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { sep } from 'node:path';

import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import type { ISpecLoadRequest } from '../interfaces/i-spec-load-request.js';
import type { ISpecLoaderParts } from '../interfaces/i-spec-loader-parts.js';

/**
 * Reads an OpenAPI 3.0 or 3.1 spec, with every file its relative `$ref`s reach, into a typed
 * document that remembers which file and line each node came from.
 *
 * @remarks
 * A spec it cannot use is a fatal diagnostic at the best known position; a repeated key is an error
 * and loading carries on. Relative file references are bundled in here; internal references are
 * neither followed nor checked: the reference resolver does that, when the SDK model asks.
 */
export class SpecLoaderService {
  /**
   * @param parts - the parser, validator, bundler, position mapper, normaliser and diagnostic
   *   service that loading runs.
   */
  constructor(private readonly parts: ISpecLoaderParts) {}

  /**
   * Loads one root spec and the files it references.
   *
   * @param request - the root spec and whether remote references may be fetched. Exactly one root
   *   is supported until several roots are combined (F1); the build stage refuses more before
   *   asking. Locations in diagnostics report each file with `/` separators, whatever the
   *   operating system, so output does not depend on the machine (P3).
   * @param collector - receives every finding.
   * @returns the source files, the bundled data, the typed document and the position index, or
   *   `null` when the document does not have the shape OpenAPI requires. Each such problem is an
   *   `OAS/NotValid` error in the collector, and the caller stops before building the SDK model
   *   (ruling R28, as config R12).
   * @throws PipelineStoppedException when the root file is missing or cannot be read (a
   *   directory, no permission), when it or a referenced file is not well-formed YAML or JSON, or
   *   when the root is not OpenAPI 3.0.x or 3.1.x.
   * @throws Error when the request names other than one root, which is a caller fault.
   */
  async load(
    request: ISpecLoadRequest,
    collector: DiagnosticCollector,
  ): Promise<ISpecDocument | null> {
    const [path] = request.specPaths;
    if (path === undefined || request.specPaths.length > 1) {
      throw new Error(`the spec loader takes one root spec, not ${request.specPaths.length}`);
    }
    const file = path.split(sep).join('/');
    if (!existsSync(path)) {
      this.parts.specDiagnosticService.raiseFatal(
        collector,
        null,
        `The spec file ${file} does not exist.`,
      );
    }
    const rawBytes = await this.readSpecFile(path, file, collector);
    const parsed = this.parts.specParserService.parse(file, rawBytes, collector);
    const openapiVersion = this.parts.specValidationService.requireSupportedVersion(
      parsed.data,
      parsed.positions,
      collector,
    );
    const bundled = this.parts.specBundlerService.bundle(
      { path, rawBytes, isRemote: false },
      parsed,
      collector,
    );
    const positions = this.parts.originMappedPositionIndexService.build(bundled);
    const document = this.parts.specValidationService.validateDocument(
      bundled.data,
      positions,
      collector,
    );
    if (document === null) {
      return null;
    }
    return {
      path,
      sourceFiles: bundled.sourceFiles,
      bundledDocument: bundled.data,
      document: this.parts.openApiNormaliserService.normalise(document),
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
  private async readSpecFile(
    path: string,
    file: string,
    collector: DiagnosticCollector,
  ): Promise<Uint8Array> {
    try {
      return await readFile(path);
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)) {
        throw error;
      }
      return this.parts.specDiagnosticService.raiseFatal(
        collector,
        null,
        `The spec file ${file} cannot be read: ${error.message}.`,
      );
    }
  }
}
