import {
  findDeclaredResponseType,
  type IMethodModel,
  type IResourceModel,
  type ISdkModel,
  sharedResourceName,
} from '@stainlex/sdk-model';
import type { ILanguageProfile, IOutputFile, IWrittenResource } from '@stainlex/writer-kit';

import type { IApiMdGroup } from '../interfaces/i-api-md-group.js';
import type { ApiMdMethodLineService } from './api-md-method-line.service.js';

/** Where `api.md` sits in an SDK repository. */
const apiMdFilePath = 'api.md';

/** The marker that starts the name of a models-only resource, `$shared`. */
const modelOnlyPrefix = '$';

/** Whether a group is the `$shared` one. */
const isSharedGroupPath = (path: readonly string[]): boolean => path[0] === sharedResourceName;

/**
 * Writes `api.md`, the SDK's reference of what it exports and which calls it offers (F34).
 *
 * @remarks
 * Grouped by resource, a sub-resource under its parent at one heading deeper. Each group lists its
 * `Types:` (declared models, then the inferred response types and webhook event unions its methods
 * declare), then its `Methods:`. Entries follow the SDK model's order, which the writer's files
 * follow too; AN's alphabetical type order cannot be told from its config order, because the config
 * was derived from `api.md` (UNCONFIRMED). The format is that of `api.md` in `@anthropic-ai/sdk`
 * 0.85.0, pinned in the parity cache; everything it shows no example of is UNCONFIRMED:
 * - the methods that sit on the client are listed first, under no heading;
 * - a models-only resource such as `$shared` comes before the resources, titled by its name (AN
 *   places `# Shared` first, so this one is confirmed); a profile may title it otherwise and list its
 *   types with no label (`ILanguageProfile.apiMdSharedGroupHeading`, Python's `# Shared Types`);
 * - `document: false` on a resource removes it and all its sub-resources (controller ruling, so no
 *   undocumented endpoint leaks), and removes a method's own response type with the method;
 * - a WebSocket method is not listed;
 * - a model is named as the SDK exports it: the target's naming overrides are applied first
 *   (`ILanguageProfile.applyNamingOverrides`, the writer's own rename), so a model renamed by a
 *   `type_name` is listed by its new name, as A's `api.md` lists `RawContentBlockStartEvent`
 *   (`A api.md:93@40155da`) for the class its `types/raw_content_block_start_event.py` writes;
 * - where the profile says so (`listsModelOnlyGroupsInResourceOrder`), a models-only resource that
 *   is not `$shared` is listed where it stands in the config, each ancestor with no group of its
 *   own given its heading alone, as I writes `# ILGS`, `## v1` after `# Enrichments`
 *   (`I api.md:65-72@12b6674`; task 481).
 */
export class ApiMdFileService {
  /**
   * @param languageProfile - the target's rules: says which resources, methods and models are
   *   written, and where, titles a models-only resource and names webhook event unions.
   * @param apiMdMethodLineService - writes the method entries.
   */
  constructor(
    private readonly languageProfile: ILanguageProfile,
    private readonly apiMdMethodLineService: ApiMdMethodLineService,
  ) {}

  /**
   * Builds `api.md`.
   *
   * @param sdkModel - the SDK model; `api.md` names its models as the writer does, by the target's
   *   naming overrides (`ILanguageProfile.applyNamingOverrides`), the one place a rename is made.
   * @returns `api.md`: the title, the client's own methods, then one group per documented resource.
   */
  build(sdkModel: ISdkModel): IOutputFile {
    const model = this.languageProfile.applyNamingOverrides(sdkModel);
    const clientMethods = this.apiMdMethodLineService.listMethodLines(
      'client',
      this.languageProfile.clientMethodsFilePath,
      model.client.methods,
      model,
    );
    const sections = [
      ...(this.languageProfile.hasApiMdTitle ? [`# ${model.client.className}`] : []),
      ...(clientMethods.length === 0 ? [] : [this.renderList('Methods:', clientMethods)]),
      ...this.buildGroups(model).map((group) => this.renderGroup(group)),
    ];
    return { path: apiMdFilePath, content: `${sections.join('\n\n')}\n` };
  }

  /**
   * Builds every group: the models-only ones first, then the resources', or, where the profile
   * lists models-only groups in resource order, those it cannot place first and the rest in
   * resource order.
   *
   * @param model - the SDK model.
   * @returns the groups, in order.
   * @throws Error, as an internal guard, for a written resource's group the resource tree does not
   *   reach, which would otherwise be left out of `api.md` unseen.
   */
  private buildGroups(model: ISdkModel): IApiMdGroup[] {
    const modelOnlyGroups = this.buildModelOnlyGroups(model);
    const resourceGroups = this.buildResourceGroups(model);
    if (!this.languageProfile.listsModelOnlyGroupsInResourceOrder) {
      return [...modelOnlyGroups, ...resourceGroups];
    }
    const placed = this.placeGroups(
      model.resources,
      [],
      [...modelOnlyGroups, ...resourceGroups],
      model,
    );
    const unplaced = resourceGroups.find((group) => !placed.includes(group));
    if (unplaced !== undefined) {
      throw new Error(
        `api.md places no group for the written resource ${unplaced.path.join('.')}, which the resource tree lacks`,
      );
    }
    return [...modelOnlyGroups.filter((group) => !placed.includes(group)), ...placed];
  }

  /**
   * Lists the groups of a resource tree in config order, depth first: each resource's own group,
   * or its heading alone when a group lies below it, then its sub-resources'.
   *
   * @param resources - the resources at one level.
   * @param parentPath - their parent's names from the top.
   * @param groups - every group, keyed by `path`.
   * @param model - the SDK model, whose casing titles a heading.
   * @returns the groups, in order.
   */
  private placeGroups(
    resources: readonly IResourceModel[],
    parentPath: readonly string[],
    groups: readonly IApiMdGroup[],
    model: ISdkModel,
  ): IApiMdGroup[] {
    return resources.flatMap((resource) => {
      const path = [...parentPath, resource.name];
      const below = this.placeGroups(resource.subresources, path, groups, model);
      const own = groups.find((group) => group.path.join('.') === path.join('.')) ?? null;
      if (own !== null) {
        return [own, ...below];
      }
      return below.length === 0 ? [] : [this.toHeadingGroup(path, model), ...below];
    });
  }

  /**
   * Builds a heading with nothing under it, for a resource only its sub-resources' groups are listed for.
   *
   * @param path - the resource's names from the top.
   * @param model - the SDK model.
   * @returns the group.
   */
  private toHeadingGroup(path: readonly string[], model: ISdkModel): IApiMdGroup {
    return {
      path,
      heading: this.languageProfile.toTypeName(path.at(-1) ?? '', model.casing),
      depth: path.length,
      typeLines: [],
      methodLines: [],
    };
  }

  /**
   * Builds the groups of the resources that only declare models, `$shared` among them.
   *
   * @param model - the SDK model.
   * @returns one group per such resource, with its models as types and no methods.
   */
  private buildModelOnlyGroups(model: ISdkModel): IApiMdGroup[] {
    return this.languageProfile.listModelOnlyResourcePaths(model).map((resourcePath) => {
      const filePath = this.languageProfile.toModelOnlyFilePath(resourcePath);
      const name = (resourcePath.at(-1) ?? '').replace(modelOnlyPrefix, '');
      return {
        path: resourcePath,
        heading: this.findModelOnlyHeading(resourcePath, name, model),
        depth: resourcePath.length,
        typeLines: this.languageProfile.renderApiMdTypes(
          filePath,
          this.languageProfile
            .listWrittenModels(resourcePath, model)
            .map(({ name: typeName }) => typeName),
          model,
        ),
        methodLines: [],
      };
    });
  }

  /**
   * Titles a models-only group: `$shared` by the profile's own heading where it has one, every
   * other group by its resource's name.
   *
   * @param resourcePath - the group's resource path.
   * @param name - the resource's name without its `$`.
   * @param model - the SDK model.
   * @returns the heading's text.
   */
  private findModelOnlyHeading(
    resourcePath: readonly string[],
    name: string,
    model: ISdkModel,
  ): string {
    return (
      (isSharedGroupPath(resourcePath) ? this.languageProfile.apiMdSharedGroupHeading : null) ??
      this.languageProfile.toTypeName(name, model.casing)
    );
  }

  /**
   * Builds the group of every written, documented resource, depth first.
   *
   * @param model - the SDK model.
   * @returns the groups, in the order the layout lists the resources.
   */
  private buildResourceGroups(model: ISdkModel): IApiMdGroup[] {
    return this.languageProfile
      .listWrittenResources(model)
      .filter((location, _index, locations) => this.isDocumented(location, locations))
      .map((location) => ({
        path: location.names,
        heading: this.languageProfile.toTypeName(location.resource.name, model.casing),
        depth: location.names.length,
        typeLines: this.languageProfile.renderApiMdTypes(
          location.filePath,
          this.listTypeNames(location, model),
          model,
        ),
        methodLines: this.apiMdMethodLineService.listLocationLines(location, model),
      }));
  }

  /**
   * Whether a resource is documented: it and every ancestor is, since `document: false` hides the
   * resource's whole subtree.
   *
   * @param location - a written resource.
   * @param locations - every written resource.
   * @returns `false` when the resource or one of its ancestors is `document: false`.
   */
  private isDocumented(
    location: IWrittenResource,
    locations: readonly IWrittenResource[],
  ): boolean {
    return locations
      .filter(
        ({ names }) =>
          names.length <= location.names.length &&
          names.every((name, index) => location.names[index] === name),
      )
      .every(({ resource }) => resource.isDocumented);
  }

  /**
   * Names the types a resource's file declares: its models, then the response type each documented
   * method declares (an alias shares its target's), then its webhook event unions.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the type names, in that order.
   */
  private listTypeNames(location: IWrittenResource, model: ISdkModel): string[] {
    const { resource } = location;
    const declaringMethods = this.languageProfile
      .listWrittenMethods(resource.methods)
      .filter(
        (method, index, written) =>
          method.isDocumented &&
          written.findIndex((earlier) => this.isSameDeclaration(earlier, method)) === index,
      );
    return [
      ...this.languageProfile.listWrittenModels(location.names, model).map(({ name }) => name),
      ...declaringMethods.flatMap((method) => this.listResponseTypeNames(method)),
      ...this.languageProfile
        .listWrittenWebhookMethods(resource)
        .map((method) =>
          this.languageProfile.toWebhookEventTypeName(location.className, method, model.casing),
        ),
    ];
  }

  /**
   * Names a method's response-side types: its inferred response type unless it is read as a stream,
   * then its stream event type: its `streaming` block's, else that of the stream the target writes
   * for a method with no block (`ILanguageProfile.findWrittenStreaming`), as hypeman-ts lists
   * `InstanceLogsResponse`, the event type of `instances.logs`, whose config has no block
   * (`api.md:48@22f83f9d`; H5).
   *
   * @param method - a method that declares its types.
   * @returns the names, in declaration order.
   */
  private listResponseTypeNames(method: IMethodModel): string[] {
    const isDeclared = !this.languageProfile.isStreamedResponseKind(method.responseKind);
    const streaming = method.streaming ?? this.languageProfile.findWrittenStreaming(method);
    const eventTypeName = streaming?.eventTypeName ?? null;
    return [
      ...(isDeclared &&
      method.responseTypeName !== null &&
      findDeclaredResponseType(method) !== null
        ? [method.responseTypeName]
        : []),
      ...(eventTypeName === null ? [] : [eventTypeName]),
    ];
  }

  /**
   * Whether two methods declare the same types: an alias and its target do.
   *
   * @param first - a method.
   * @param second - another method of the same resource.
   * @returns `true` when they share a declaration.
   */
  private isSameDeclaration(first: IMethodModel, second: IMethodModel): boolean {
    return (first.aliasOf ?? first.name) === (second.aliasOf ?? second.name);
  }

  /**
   * Renders one group: its heading, then its non-empty `Types:` and `Methods:` lists.
   *
   * @param group - the group.
   * @returns the group's text.
   */
  private renderGroup(group: IApiMdGroup): string {
    return [
      `${'#'.repeat(group.depth)} ${group.heading}`,
      ...(group.typeLines.length === 0 ? [] : [this.renderTypeList(group)]),
      ...(group.methodLines.length === 0 ? [] : [this.renderList('Methods:', group.methodLines)]),
    ].join('\n\n');
  }

  /**
   * Renders a group's types: with the profile's label, or with none for a `$shared` group the
   * profile titles itself (`apiMdSharedGroupHeading`).
   *
   * @param group - the group.
   * @returns the list's text.
   */
  private renderTypeList(group: IApiMdGroup): string {
    const hasOwnHeading =
      isSharedGroupPath(group.path) && this.languageProfile.apiMdSharedGroupHeading !== null;
    return this.renderList(
      hasOwnHeading ? null : this.languageProfile.apiMdTypesLabel,
      group.typeLines,
    );
  }

  /**
   * Renders a labelled list.
   *
   * @param label - `Types:` or `Methods:`, or `null` for lines that carry their own labels.
   * @param lines - the entries.
   * @returns the label, a blank line, then the entries; the lines alone when there is no label.
   */
  private renderList(label: string | null, lines: readonly string[]): string {
    return (label === null ? lines : [label, '', ...lines]).join('\n');
  }
}
