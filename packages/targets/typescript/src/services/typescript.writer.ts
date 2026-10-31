import type { ISdkModel } from '@stainlex/sdk-model';
import {
  type IOutputFile,
  type ITargetCheckCommand,
  type ITargetWriter,
  type ITargetWriterContext,
  TargetCheckStep,
} from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ITypeScriptWriterParts } from '../interfaces/i-typescript-writer-parts.js';

/**
 * Writes a TypeScript SDK shaped like a Stainless-generated one (lithic-node v0.143.0) from the SDK
 * model alone (F21).
 *
 * @remarks
 * Only the client, the entry point and the resource files are generated in `src/`; everything else
 * there is a runtime file copied from `runtime/src/`. Each resource also gets an endpoint test file
 * under `tests/api-resources/` (F35). Every file is stamped with the generator version and
 * formatted by Prettier, so the output is the same bytes on every platform and run (P3).
 *
 * The check commands are package bin specifiers, resolved from stainlex's own installation and run
 * with Node, so checking an SDK needs no network and no shell. They run from a directory holding
 * check-only configs that point them at the output (ruling G42), so `tsconfig.json` and Jest's
 * config there are those configs, not the SDK's own.
 */
export class TypeScriptWriter implements ITargetWriter {
  readonly target = typescriptTarget;

  readonly checkCommands: readonly ITargetCheckCommand[] = [
    {
      step: TargetCheckStep.lint,
      command: 'typescript/bin/tsc',
      args: ['--noEmit', '-p', 'tsconfig.json'],
    },
    { step: TargetCheckStep.test, command: 'jest/bin/jest.js', args: ['--ci'] },
  ];

  /**
   * @param parts - the file builders, the renderer and the formatter.
   */
  constructor(private readonly parts: ITypeScriptWriterParts) {}

  /**
   * Writes the SDK's source files.
   *
   * @param model - the SDK model.
   * @param context - the generator version, stamped into every file's header.
   * @returns the generated and runtime files, formatted.
   * @throws UnwritableSdkModelException when the model holds a shape M0 cannot write.
   */
  async write(model: ISdkModel, context: ITargetWriterContext): Promise<readonly IOutputFile[]> {
    const {
      clientFileService,
      endpointTestFileService,
      resourceFileService,
      sourceFileRendererService,
    } = this.parts;
    const generatedFiles = [
      clientFileService.buildClientFile(model),
      clientFileService.buildIndexFile(model),
      ...model.resources.map((resource) => resourceFileService.buildResourceFile(resource, model)),
      ...resourceFileService.buildModelOnlyFiles(model),
      resourceFileService.buildResourceIndexFile(model),
    ].map((sourceFile) => sourceFileRendererService.render(sourceFile));
    const testFiles = model.resources.map((resource) =>
      endpointTestFileService.buildTestFile(resource, model),
    );
    const runtimeFiles = await this.parts.runtimeFilesService.readRuntimeFiles(
      model.client.className,
    );
    const header = `// File generated from our OpenAPI spec by stainlex ${context.generatorVersion}.\n\n`;
    return Promise.all(
      [...generatedFiles, ...runtimeFiles, ...testFiles].map((file) =>
        this.parts.formatter.format({ path: file.path, content: `${header}${file.content}` }),
      ),
    );
  }
}
