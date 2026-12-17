import { join, resolve } from 'node:path';

import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { IMonitorApiModel } from '@stainlex/monitor';
import type { IOutputFile } from '@stainlex/writer-kit';

import type { IPostmanGenerateOutcome } from '../interfaces/i-postman-generate-outcome.js';
import type { IPostmanGenerateRequest } from '../interfaces/i-postman-generate-request.js';
import type { IPostmanGenerateSteps } from '../interfaces/i-postman-generate-steps.js';
import type { IPostmanGeneratedFiles } from '../interfaces/i-postman-generated-files.js';
import type { IPostmanModuleParts } from '../interfaces/i-postman-module-parts.js';

/**
 * The `postman generate` use case (F49, design §3.1): the SDK model and the transformed spec in, the collection and its
 * environment files out, written under `--out`.
 *
 * @remarks
 * - Steps: load the model; convert the transformed spec; index the kept methods and pair each converter request with
 *   them; assemble the folders and requests; set the auth and build the environments; set the stable IDs and
 *   serialise; then write, or only list under `--dry-run`.
 * - A run that stops before the model fails as `lint` does: `isFailing`, the build's own diagnostics, nothing written.
 * - The converter's refusals are thrown, not returned: `Postman/ConverterMissing` (exit 2) and
 *   `Postman/ConversionFailed` (exit 1) reach the CLI's exit-code mapping as every `DomainException` does.
 * - It writes only the files the identity step names, each under `--out` (resolved against the start directory),
 *   overwriting a file of the same name and leaving every other file there alone. It never opens a socket.
 */
export class PostmanCollectionService {
  /**
   * @param parts - the model loader, the converter, the file system and the diagnostics module.
   * @param steps - the index, match, assembly, auth, environment and identity steps.
   */
  constructor(
    private readonly parts: Pick<
      IPostmanModuleParts,
      'loadApiModel' | 'converter' | 'fileSystem' | 'diagnosticsModule'
    >,
    private readonly steps: IPostmanGenerateSteps,
  ) {}

  /**
   * Generates the collection and its environment files.
   *
   * @param request - the build source, the `--out` directory and whether this is a dry run.
   * @returns the files written (or listed), the counts, the findings in F4's order and whether the run fails.
   * @throws PostmanConverterMissingException (`Postman/ConverterMissing`, exit 2) when the converter is not set up.
   * @throws PostmanConversionFailedException (`Postman/ConversionFailed`, exit 1) when the converter refuses the spec.
   */
  async generate(request: IPostmanGenerateRequest): Promise<IPostmanGenerateOutcome> {
    const { apiModel, diagnostics, enabledTargets } = await this.parts.loadApiModel.load(
      request.buildSource,
    );
    if (apiModel === null) {
      return {
        files: [],
        requestCount: 0,
        folderCount: 0,
        endpointsNotInSdk: 0,
        diagnostics,
        isFailing: true,
      };
    }
    const collector = this.parts.diagnosticsModule.createCollector();
    const { assembly, endpointsNotInSdk, files } = await this.buildFiles(
      apiModel,
      enabledTargets,
      collector,
    );
    if (!request.isDryRun) {
      await this.writeFiles(
        resolve(request.buildSource.startDirectory, request.outputDirectory),
        files,
      );
    }
    const directory = request.outputDirectory.replace(/[\\/]+$/, '');
    return {
      files: files.map(({ path }) => `${directory}/${path}`),
      requestCount: assembly.requestCount,
      folderCount: assembly.folderCount,
      endpointsNotInSdk,
      diagnostics: collector.list(),
      isFailing: false,
    };
  }

  /**
   * Runs the steps from the converter to the serialised files.
   *
   * @param apiModel - the SDK model and the loaded spec.
   * @param enabledTargets - the config's targets without `skip: true`.
   * @param collector - collects every step's findings.
   * @returns the assembly, for its counts, the endpoints not in the SDK and the files: the collection first, then each
   *   environment.
   */
  private async buildFiles(
    apiModel: IMonitorApiModel,
    enabledTargets: readonly string[],
    collector: DiagnosticCollector,
  ): Promise<IPostmanGeneratedFiles> {
    const { model, spec } = apiModel;
    const { methodIndex, requestMatch, assembler, auth, environment, identity } = this.steps;
    const converted = await this.parts.converter.convert(spec.bundledDocument);
    const entries = methodIndex.listKeptMethods(model, enabledTargets);
    const pairings = requestMatch.pairRequests(converted, entries);
    [...methodIndex.listWebSocketDiagnostics(model), ...pairings.diagnostics].forEach(
      (diagnostic) => collector.add(diagnostic),
    );
    const assembly = assembler.assemble(converted, pairings, model);
    const authVariables = auth.applyAuth(assembly.collection, model, collector);
    const environments = environment.listEnvironments(assembly.collection, model, authVariables);
    identity.applyStableIds(assembly.collection);
    return {
      assembly,
      endpointsNotInSdk: pairings.requestsNotInSdk,
      files: identity.toCollectionFiles({ collection: assembly.collection, environments }),
    };
  }

  /**
   * Writes the files into the output directory, creating it when absent.
   *
   * @param outputPath - the `--out` directory, absolute.
   * @param files - the files, each a bare file name.
   */
  private async writeFiles(outputPath: string, files: readonly IOutputFile[]): Promise<void> {
    const { fileSystem } = this.parts;
    await fileSystem.makeDirectory(outputPath);
    await Promise.all(
      files.map((file) => fileSystem.writeFile(join(outputPath, file.path), file.content)),
    );
  }
}
