import type { ISdkModel } from '@stainlex/sdk-model';
import {
  buildSourceFileHeader,
  type IFormatter,
  type ILanguageProfile,
  type IOutputFile,
  type ITargetCheckCommand,
  type ITargetInspection,
  type ITargetWriter,
  type ITargetWriterContext,
  type IToolCommand,
  TargetReleaseState,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { reservedTypeNames } from '../constants/python-keywords.constant.js';
import { hasJsonLinesMethod } from '../constants/runtime-templates.constant.js';
import { pythonCommentMarker, pythonTarget } from '../constants/python-target.constant.js';
import { PythonResourceSurface } from '../enums/python-resource-surface.enum.js';
import type { IPythonWriterParts } from '../interfaces/i-python-writer-parts.js';

/** The suffix of a Python source file: what is formatted and given the generated-file header. */
const pythonSourceSuffix = '.py';

/**
 * INTERIM (task 410): the resource classes a real build declares. The runtime on this branch has no
 * `_response` module (task 407), so a module that imported the response wrappers would not load. Until
 * it lands, a build writes the sync and async resource classes without the wrappers, and the wrappers
 * stay an `Unsupported/BehaviourNotWritten` Warning (`skeletonOmittedBehaviours`). The services write
 * the full observed module (`PythonResourceSurface.full`, unit-tested); delete this constant, and pass
 * `full`, when task 407 lands.
 */
const interimResourceSurface = PythonResourceSurface.withoutResponseWrappers;

/**
 * Writes the Python walking skeleton (M4 task 325): a synchronous client for the subset of the SDK
 * model `PythonSkeletonScopeService` admits, shaped like a Stainless Python SDK (F22).
 *
 * @remarks
 * - The output is `pyproject.toml` and `src/<package_name>/`: the generated modules, the bannered
 *   templates and the bannerless runtime core (see the services' remarks for each file's evidence).
 *   The runtime core includes `_response.py` and `_streaming.py`, whose slots are filled from the
 *   SDK model, and `_decoders/jsonl.py` when a JSON Lines method is written.
 * - Every generated Python file starts with `settings.file_header`, then
 *   `# File generated from our OpenAPI spec by stainlex <version>.`: the observed first line
 *   (`I _client.py:1@12b6674`) with stainlex as the generator, as the TypeScript writer writes it.
 *   The runtime core carries no header, as in the observed SDKs (tier 2).
 * - Every Python file is formatted by ruff (`RuffFormatter`, task 321), so the output is the same
 *   bytes on every platform and run (P3).
 * - It is in `preview` (ruling ON-22): only `stainlex conformance --target python` builds it; for
 *   `build`, `lint` and `watch` an enabled `targets.python` stays a `Config/NotYetHonoured` Warning.
 *   The M5 gate flips it to `shipped`.
 * - It declares no check command yet: linting and testing the Python output (pyright, pytest) come
 *   with the writer's build-out and task 327.
 */
export class PythonWriter implements ITargetWriter {
  readonly releaseState = TargetReleaseState.preview;

  readonly target = pythonTarget;

  /** The PascalCase keywords (`None`, `True`, `False`). */
  readonly reservedTypeNames = reservedTypeNames;

  readonly checkCommands: readonly ITargetCheckCommand[] = [];

  /** No README check yet: the README block check is TypeScript-shaped (M5 task 423). */
  readonly readmeCheckCommand: IToolCommand | null = null;

  /**
   * @param parts - the layout, the scope check, the file builders, the runtime and the formatter.
   * @param languageProfile - the Python language profile, built from the same layout.
   * @param formatter - formats every Python file.
   */
  constructor(
    private readonly parts: IPythonWriterParts,
    readonly languageProfile: ILanguageProfile,
    private readonly formatter: IFormatter,
  ) {}

  /**
   * No check-only configs: the skeleton declares no check command.
   *
   * @returns none.
   */
  buildCheckConfigFiles(): readonly IOutputFile[] {
    return [];
  }

  /** {@inheritDoc ITargetWriter.inspect} */
  inspect(model: ISdkModel): ITargetInspection {
    return this.parts.pythonSkeletonScopeService.inspect(model);
  }

  /**
   * Writes the SDK's files.
   *
   * @param model - the SDK model, with no shape `inspect` lists.
   * @param context - the generator version, stamped into every generated file's header.
   * @returns the files, formatted.
   * @throws UnwritableSdkModelException, as an internal guard, for a model with a shape `inspect`
   *   lists, which core never writes.
   */
  async write(model: ISdkModel, context: ITargetWriterContext): Promise<readonly IOutputFile[]> {
    const [unwritableShape] = this.inspect(model).shapes;
    if (unwritableShape !== undefined) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        unwritableShape.description,
        `listed by inspect (${unwritableShape.owner}); core does not write such a model`,
      );
    }
    const { pythonLayoutService, runtimeFilesService, runtimeTemplateService } = this.parts;
    const packageName = pythonLayoutService.requirePackageName(model);
    const isJsonLinesWritten = hasJsonLinesMethod(pythonLayoutService.listWrittenResources(model));
    const [coreFiles, templateFiles, jsonLinesFiles] = await Promise.all([
      runtimeFilesService.readRuntimeFiles(packageName, model.client.environmentVariablePrefix),
      runtimeFilesService.readTemplateFiles(packageName, model.client.className),
      isJsonLinesWritten ? runtimeFilesService.readJsonLinesFiles(packageName) : [],
    ]);
    const runtimeFiles = [
      ...coreFiles,
      ...runtimeTemplateService.fillTemplates(
        templateFiles.slotted,
        model.streamingHandlers,
        isJsonLinesWritten,
      ),
      ...jsonLinesFiles,
    ];
    const header = buildSourceFileHeader(
      model.client.fileHeader,
      context.generatorVersion,
      pythonCommentMarker,
    );
    const generatedFiles = [...templateFiles.bannered, ...this.buildGeneratedFiles(model)].map(
      (file) => ({
        path: file.path,
        content: `${header}${file.content}`,
      }),
    );
    return Promise.all(
      [...generatedFiles, ...runtimeFiles].map((file) =>
        file.path.endsWith(pythonSourceSuffix)
          ? this.formatter.format(file)
          : Promise.resolve(file),
      ),
    ).then((files) => [...files, this.parts.packageFileService.buildPyproject(model)]);
  }

  /**
   * The generated Python modules: the client, the package files, the resources, and the `types/`
   * package (the models, their params twins, the methods' params types and the index files).
   */
  private buildGeneratedFiles(model: ISdkModel): IOutputFile[] {
    const {
      pythonLayoutService,
      clientFileService,
      packageFileService,
      resourceFileService,
      modelFileService,
      paramsFileService,
      paginationFileService,
      typesIndexService,
    } = this.parts;
    const resources = pythonLayoutService.listWrittenResources(model);
    const modelsByName = modelFileService.mapModelsByName(model);
    const typeModules = [
      ...modelFileService.buildModelModules(model),
      ...paramsFileService.buildParamsModules(resources, modelsByName),
    ];
    const paginationFile = paginationFileService.buildPaginationFile(model);
    return [
      clientFileService.buildClientFile(model, resources),
      ...packageFileService.buildPackageFiles(model),
      ...resources.map((location) =>
        resourceFileService.buildResourceFile(
          model,
          location,
          modelsByName,
          interimResourceSurface,
        ),
      ),
      {
        path: pythonLayoutService.toModuleFilePath(model, ['resources', '__init__']),
        content: resourceFileService.buildResourcesIndex(model, resources, interimResourceSurface),
      },
      ...typeModules.map(({ modulePath, content }) => ({
        path: pythonLayoutService.toModuleFilePath(model, modulePath),
        content,
      })),
      ...typesIndexService.buildIndexFiles(model, typeModules),
      ...(paginationFile === null ? [] : [paginationFile]),
    ];
  }
}
