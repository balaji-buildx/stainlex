import type { ISdkModel } from '@stainlex/sdk-model';
import {
  type ILanguageProfile,
  type IOutputFile,
  ReadmeSectionKind,
  requirePackageName,
} from '@stainlex/writer-kit';

import { readmeFilePath } from '../constants/readme-check.constant.js';
import type { IReadmeSectionContext } from '../interfaces/i-readme-section-context.js';
import type { IReadmeSectionServices } from '../interfaces/i-readme-section-services.js';
import type { ReadmeExampleCallService } from './readme-example-call.service.js';

/** The heading of the group of sections about using the client beyond its methods. */
const advancedUsageHeading = '## Advanced usage';

/** Writes one section of the README, `null` for one the SDK has no feature for. */
type ReadmeSectionBuilder = (context: IReadmeSectionContext) => string | null;

/**
 * Writes the SDK's `README.md`: what it is, how to install and call it, and how it behaves when a
 * request fails, is retried or times out (F34).
 *
 * @remarks
 * This service assembles the README: it resolves the package name and renders every README example
 * of the SDK model as a call, then puts the sections `ReadmeSectionService` writes in order,
 * leaving out the ones the SDK has no feature for. The order is the one the target profile plans
 * (`ILanguageProfile.readmeSectionPlan`). The model's README examples are already resolved
 * to their methods, so every call is built from the SDK model rather than written by hand.
 */
export class ReadmeFileService {
  /**
   * @param readmeExampleCallService - renders the model's README examples as calls.
   * @param readmeSectionServices - write the core, streaming and file-upload, and advanced-usage
   *   sections.
   * @param languageProfile - the writer's profile, whose target names the package the README
   *   installs.
   */
  constructor(
    private readonly readmeExampleCallService: ReadmeExampleCallService,
    private readonly readmeSectionServices: IReadmeSectionServices,
    private readonly languageProfile: ILanguageProfile,
  ) {}

  /**
   * Builds the README.
   *
   * @param model - the SDK model: the client's name, options and defaults, the package name, the
   *   docs link, the README settings and the README examples.
   * @returns `README.md`.
   * @throws MissingPackageNameException when the model names no package for the profile's target.
   * @remarks
   * Without a README example (none configured, or one that does not fit the SDK, which the SDK
   * model reports) the README still has its sections, but no code that calls a method: inventing a
   * call would mean inventing its arguments.
   */
  build(model: ISdkModel): IOutputFile {
    const context: IReadmeSectionContext = {
      model,
      packageName: requirePackageName(model, this.languageProfile.target),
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
   * Writes every section the target profile plans, in its order, `null` for one the SDK has no
   * feature for.
   *
   * @param context - the section context.
   */
  private buildSections(context: IReadmeSectionContext): Array<string | null> {
    const builders = this.listSectionBuilders();
    return this.languageProfile.readmeSectionPlan.map((kind) => builders[kind](context));
  }

  /**
   * Maps each kind of README section to the service method that writes it.
   *
   * @returns one builder for every `ReadmeSectionKind`.
   */
  private listSectionBuilders(): Record<ReadmeSectionKind, ReadmeSectionBuilder> {
    const { core: sections, streamingUpload, advanced } = this.readmeSectionServices;
    return {
      [ReadmeSectionKind.introduction]: (context) => sections.buildIntroduction(context),
      [ReadmeSectionKind.installation]: (context) => sections.buildInstallation(context),
      [ReadmeSectionKind.usage]: (context) => sections.buildUsage(context),
      [ReadmeSectionKind.streaming]: (context) => streamingUpload.buildStreaming(context),
      [ReadmeSectionKind.nestedParams]: (context) => advanced.buildNestedParams(context),
      [ReadmeSectionKind.fileUploads]: (context) => streamingUpload.buildFileUploads(context),
      [ReadmeSectionKind.errors]: (context) => sections.buildErrors(context),
      [ReadmeSectionKind.retries]: (context) => sections.buildRetries(context),
      [ReadmeSectionKind.timeouts]: (context) => sections.buildTimeouts(context),
      [ReadmeSectionKind.pagination]: (context) => sections.buildPagination(context),
      [ReadmeSectionKind.advancedUsage]: () => advancedUsageHeading,
      [ReadmeSectionKind.treeShaking]: (context) => advanced.buildTreeShaking(context),
      [ReadmeSectionKind.rawResponses]: (context) => advanced.buildRawResponses(context),
      [ReadmeSectionKind.logging]: (context) => advanced.buildLogging(context),
      [ReadmeSectionKind.undocumentedRequests]: (context) =>
        advanced.buildUndocumentedRequests(context),
      [ReadmeSectionKind.httpAgent]: (context) => advanced.buildHttpAgent(context),
      [ReadmeSectionKind.defaultHeaders]: (context) => advanced.buildDefaultHeaders(context),
      [ReadmeSectionKind.browserSupport]: (context) => advanced.buildBrowserSupport(context),
      [ReadmeSectionKind.versioning]: () => sections.buildVersioning(),
      [ReadmeSectionKind.requirements]: () => sections.buildRequirements(),
      [ReadmeSectionKind.attribution]: (context) => sections.buildAttribution(context),
    };
  }
}
