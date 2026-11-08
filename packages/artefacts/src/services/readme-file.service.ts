import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { readmeFilePath } from '../constants/readme-check.constant.js';
import type { IReadmeSectionContext } from '../interfaces/i-readme-section-context.js';
import type { ReadmeAdvancedSectionService } from './readme-advanced-section.service.js';
import type { ReadmeExampleCallService } from './readme-example-call.service.js';
import type { ReadmeSectionService } from './readme-section.service.js';
import type { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

/** The heading of the group of sections about using the client beyond its methods. */
const advancedUsageHeading = '## Advanced usage';

/**
 * Writes the SDK's `README.md`: what it is, how to install and call it, and how it behaves when a
 * request fails, is retried or times out (F34).
 *
 * @remarks
 * This service assembles the README: it resolves the package name and renders every README example
 * of the SDK model as a call, then puts the sections `ReadmeSectionService` writes in order,
 * leaving out the ones the SDK has no feature for. The model's README examples are already resolved
 * to their methods, so every call is built from the SDK model rather than written by hand.
 */
export class ReadmeFileService {
  /**
   * @param readmeExampleCallService - renders the model's README examples as calls.
   * @param readmeSectionService - writes the core sections of the README.
   * @param readmeAdvancedSectionService - writes its advanced-usage sections.
   * @param typeScriptPackageFilesService - reads the package name the README installs.
   */
  constructor(
    private readonly readmeExampleCallService: ReadmeExampleCallService,
    private readonly readmeSectionService: ReadmeSectionService,
    private readonly readmeAdvancedSectionService: ReadmeAdvancedSectionService,
    private readonly typeScriptPackageFilesService: TypeScriptPackageFilesService,
  ) {}

  /**
   * Builds the README.
   *
   * @param model - the SDK model: the client's name, options and defaults, the package name, the
   *   docs link, the README settings and the README examples.
   * @returns `README.md`.
   * @throws MissingPackageNameException when the model names no TypeScript package.
   * @remarks
   * Without a README example (none configured, or one that does not fit the SDK, which the SDK
   * model reports) the README still has its sections, but no code that calls a method: inventing a
   * call would mean inventing its arguments.
   */
  build(model: ISdkModel): IOutputFile {
    const context: IReadmeSectionContext = {
      model,
      packageName: this.typeScriptPackageFilesService.requirePackageName(model),
      slotCalls: model.readmeExamples.map((example) => ({
        example,
        call: this.readmeExampleCallService.build(model, example),
      })),
    };
    const sections = this.buildSections(context).filter(
      (section): section is string => section !== null,
    );
    return { path: readmeFilePath, content: `${sections.join('\n\n')}\n` };
  }

  /**
   * Writes every section in README order, `null` for one the SDK has no feature for.
   *
   * @param context - the section context.
   */
  private buildSections(context: IReadmeSectionContext): Array<string | null> {
    const sections = this.readmeSectionService;
    const advanced = this.readmeAdvancedSectionService;
    return [
      sections.buildIntroduction(context),
      sections.buildInstallation(context),
      sections.buildUsage(context),
      advanced.buildNestedParams(context),
      sections.buildErrors(context),
      sections.buildRetries(context),
      sections.buildTimeouts(context),
      sections.buildPagination(context),
      advancedUsageHeading,
      advanced.buildRawResponses(context),
      advanced.buildLogging(context),
      advanced.buildUndocumentedRequests(context),
      advanced.buildHttpAgent(context),
      advanced.buildDefaultHeaders(context),
      advanced.buildBrowserSupport(context),
      sections.buildVersioning(),
      sections.buildRequirements(),
      sections.buildAttribution(context),
    ];
  }
}
