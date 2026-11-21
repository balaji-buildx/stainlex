import type { IResourceConfig } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import {
  clientResourceName,
  reservedNamePrefix,
  sharedResourceName,
} from '../constants/reserved-resource-names.constant.js';
import type { IHeaderEntryModel } from '../interfaces/i-header-entry-model.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { IResourceTree } from '../interfaces/i-resource-tree.js';
import type { IResourceTreeParts } from '../interfaces/i-resource-tree-parts.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';

/**
 * Builds the resource tree from `resources` (F6): the resources, nested to any depth through
 * `subresources`, and the methods of `$client`, which sit on the client.
 *
 * @remarks
 * - `$shared` holds models only: each method under it is `Resource/SharedHasMethod` (Error, ruling
 *   M39) and is not generated.
 * - A resource name that is empty or blank is `Resource/HasEmptyName` (Error) and the resource is
 *   left out; a resource or method name that is not snake_case is `Name/NotSnakeCase` (Note) and
 *   kept.
 * - A sub-resource named like a method of the same resource, or a top-level resource named like a
 *   `$client` method, is `Resource/HasConflict` (Error), and both are left out, so neither shadows
 *   the other (UNCONFIRMED, D38: which one Stainless keeps is not documented).
 * - Refused with `Config/NotYetHonoured` (Error) rather than ignored: a `$`-reserved name used as a
 *   sub-resource. Reported with `Config/KeyNotApplicable` (Error, D49) and ignored: the keys a
 *   reserved resource cannot apply (`$client`: `subresources`, `description`, `custom`,
 *   `deprecated` and the type-name keys; `$shared`: `subresources`, `description`, `custom`, `skip`,
 *   `only`, `deprecated` and `default_request_options`) (UNCONFIRMED, D38).
 * - A conflicting method is left out before mapping, so it claims no type name and raises nothing
 *   of its own, and an alias of it is left out too.
 * - Each resource's excluded targets include its ancestors', and its methods' include its own.
 * - Each resource's default headers (`default_request_options.headers`, F10, M2a task 27) include its
 *   ancestors', the nearest resource, and the later of two spellings on one resource, winning for a
 *   name in any case (OD-29, UNCONFIRMED). `$client`'s are
 *   refused and `$shared`'s reported by `ResourceTreeReportService`.
 *
 * `ResourceTreeReportService` words and locates these findings; this service decides what is built.
 */
export class ResourceTreeService {
  /**
   * @param parts - the services that report the tree's findings, name type prefixes, read target
   *   attributes, map methods and read default headers.
   */
  constructor(private readonly parts: IResourceTreeParts) {}

  /**
   * Builds the resource tree of one config.
   *
   * @param context - the build context.
   * @returns the resources and the client's methods, in the config's source order.
   */
  buildTree(context: ISdkModelBuildContext): IResourceTree {
    this.claimResourceClassNames(context);
    const names = context.keyOrder.listChildNames(['resources']);
    this.parts.resourceTreeReportService.reportReservedResources(context);
    const resourceNames = names.filter(
      (name) => name !== clientResourceName && name !== sharedResourceName,
    );
    const conflictingNames = this.parts.resourceTreeReportService.reportConflicts(
      ['resources', clientResourceName],
      resourceNames,
      ['resources'],
      context,
    );
    return {
      resources: resourceNames
        .filter((name) => !conflictingNames.includes(name))
        .flatMap((name) => this.buildResource(['resources', name], [], [], context) ?? []),
      clientMethods:
        names.includes(clientResourceName) || this.hasSpecClientMethods(context)
          ? this.mapClientMethods(conflictingNames, context)
          : [],
    };
  }

  /**
   * Lists every method of a tree in source order: the given methods, then each resource's own and
   * its sub-resources'.
   *
   * @param resources - the resources.
   * @param methods - the methods of the level above them: the client's, at the top.
   * @returns the methods, parents before children.
   */
  listMethods(
    resources: readonly IResourceModel[],
    methods: readonly IMethodModel[],
  ): IMethodModel[] {
    return [
      ...methods,
      ...resources.flatMap((resource) => this.listMethods(resource.subresources, resource.methods)),
    ];
  }

  /**
   * Claims every resource's class name before any method is mapped (F7, M5c task 494), each in its
   * parent's family and in the SDK-wide set, so an inferred method type name or a normalizer V2
   * shared name that equals one is numbered with `Name/Collision`. A declared model with such a
   * name was renamed when the models were declared (`ModelDeclarationService`).
   */
  private claimResourceClassNames(context: ISdkModelBuildContext): void {
    const classNames = this.parts.modelNamingService.listResourceClassNames(
      context.keyOrder,
      context.casing,
    );
    for (const [family, names] of classNames) {
      context.claimedTypeNamesByFamily.set(family, names);
      names.forEach((name) => context.claimedTypeNames.add(name));
    }
  }

  /**
   * Reads the three boolean flags a resource's config sets.
   *
   * @param config - the resource's config, or `undefined` when it has none.
   * @returns `isCustom` (`custom: true`), `isDocumented` (false only for `document: false`) and
   *   `isStandaloneApi` (`standalone_api: true`).
   */
  private readFlags(
    config: IResourceConfig | undefined,
  ): Pick<IResourceModel, 'isCustom' | 'isDocumented' | 'isStandaloneApi'> {
    return {
      isCustom: config?.custom === true,
      isDocumented: config?.document !== false,
      isStandaloneApi: config?.standalone_api === true,
    };
  }

  /**
   * Builds one resource and, recursively, its sub-resources.
   *
   * @param keyTokens - the resource's key tokens.
   * @param inheritedTargets - the targets its ancestors exclude.
   * @param inheritedHeaders - the default headers its ancestors send.
   * @param context - the build context.
   * @returns the resource, or `null` when it is left out with a finding.
   */
  private buildResource(
    keyTokens: readonly string[],
    inheritedTargets: readonly string[],
    inheritedHeaders: readonly IHeaderEntryModel[],
    context: ISdkModelBuildContext,
  ): IResourceModel | null {
    const location = this.parts.resourceTreeReportService.locate(keyTokens, context);
    if (!this.isBuildable(keyTokens, location, context)) {
      return null;
    }
    const config = this.findConfig(keyTokens, context);
    const excludedTargets = this.parts.targetAttributeService.resolveExcludedTargets(
      config ?? {},
      inheritedTargets,
      () => {
        this.parts.targetAttributeService.reportSkipAndOnly(location, context.collector);
      },
    );
    const defaultHeaders = this.resolveDefaultHeaders(keyTokens, config, inheritedHeaders, context);
    const subresourceTokens = [...keyTokens, 'subresources'];
    const conflictingNames = this.parts.resourceTreeReportService.reportConflicts(
      keyTokens,
      context.keyOrder.listChildNames(subresourceTokens),
      subresourceTokens,
      context,
    );
    const resourceMethods = this.parts.resourceMappingService.mapMethods(
      {
        keyTokens,
        config,
        typePrefix: this.resolveTypePrefix(keyTokens, config, context),
        excludedTargets,
        droppedMethodNames: conflictingNames,
      },
      context,
    );
    return {
      name: keyTokens.at(-1) ?? '',
      description: config?.description ?? null,
      ...resourceMethods,
      subresources: context.keyOrder
        .listChildNames(subresourceTokens)
        .filter((name) => !conflictingNames.includes(name))
        .flatMap(
          (name) =>
            this.buildResource(
              [...subresourceTokens, name],
              excludedTargets,
              defaultHeaders,
              context,
            ) ?? [],
        ),
      excludedTargets,
      deprecation: this.parts.targetAttributeService.resolveDeprecation(config?.deprecated),
      ...this.readFlags(config),
      defaultHeaders,
    };
  }

  /**
   * Resolves the headers every request of a resource sends: its ancestors', then its own
   * `default_request_options.headers` in config order, keeping only the last entry of each name
   * matched case-insensitively. So the nearest resource wins over an ancestor, and the later of two
   * spellings on one resource wins (OD-24, OD-29; UNCONFIRMED).
   */
  private resolveDefaultHeaders(
    keyTokens: readonly string[],
    config: IResourceConfig | undefined,
    inheritedHeaders: readonly IHeaderEntryModel[],
    context: ISdkModelBuildContext,
  ): IHeaderEntryModel[] {
    const ownHeaders = this.parts.clientOptionModelService.buildDefaultHeaders(
      [...keyTokens, 'default_request_options', 'headers'],
      config?.default_request_options?.headers,
      context,
    );
    const headers = [...inheritedHeaders, ...ownHeaders];
    return headers.filter(
      ({ name }, index) =>
        !headers.slice(index + 1).some((later) => later.name.toLowerCase() === name.toLowerCase()),
    );
  }

  /**
   * Maps the methods of `$client`, whose inferred type names have no resource prefix
   * (UNCONFIRMED, D38).
   */
  private mapClientMethods(
    droppedMethodNames: readonly string[],
    context: ISdkModelBuildContext,
  ): IMethodModel[] {
    const keyTokens = ['resources', clientResourceName];
    const config = context.config.resources?.[clientResourceName];
    this.parts.resourceTreeReportService.reportMethodNames(keyTokens, context);
    return this.parts.resourceMappingService.mapMethods(
      {
        keyTokens,
        config,
        typePrefix: '',
        droppedMethodNames,
        excludedTargets: this.parts.targetAttributeService.resolveExcludedTargets(
          config ?? {},
          [],
          () => {
            this.parts.targetAttributeService.reportSkipAndOnly(
              this.parts.resourceTreeReportService.locate(keyTokens, context),
              context.collector,
            );
          },
        ),
      },
      context,
    ).methods;
  }

  /** Whether an operation declares a client method with `x-stainless-method` (F8). */
  private hasSpecClientMethods(context: ISdkModelBuildContext): boolean {
    return context.specMethodDeclarations.some(
      ({ resourceKeyTokens }) => resourceKeyTokens[1] === clientResourceName,
    );
  }

  /**
   * Checks a resource's name and placement, reporting what is wrong.
   *
   * @returns `false` when the resource is left out.
   */
  private isBuildable(
    keyTokens: readonly string[],
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): boolean {
    const name = keyTokens.at(-1) ?? '';
    const isNested = keyTokens.length > 2;
    if (name.trim() === '') {
      context.collector.add({
        code: 'Resource/HasEmptyName',
        severity: DiagnosticSeverity.error,
        message: 'A resource name is empty, so the resource is not generated.',
        location,
        target: null,
        fix: null,
      });
      return false;
    }
    if (isNested && name.startsWith(reservedNamePrefix)) {
      this.parts.resourceTreeReportService.refuse(
        keyTokens,
        `${name} is reserved at the top level of resources only, so this sub-resource is not generated`,
        context,
      );
      return false;
    }
    this.parts.resourceTreeReportService.reportNotSnakeCase(name, location, context);
    this.parts.resourceTreeReportService.reportMethodNames(keyTokens, context);
    return true;
  }

  /**
   * Names a resource's type prefix from its own name and its ancestors' (F7).
   */
  private resolveTypePrefix(
    keyTokens: readonly string[],
    config: IResourceConfig | undefined,
    context: ISdkModelBuildContext,
  ): string {
    return this.parts.modelNamingService.resolveTypePrefix(
      this.listResourceNames(keyTokens),
      config?.standalone_api === true,
      config?.use_namespace_in_type_names === true,
      context.casing,
    );
  }

  /** Looks a resource's config up by walking `resources` and each `subresources` down to it. */
  private findConfig(
    keyTokens: readonly string[],
    context: ISdkModelBuildContext,
  ): IResourceConfig | undefined {
    const [topName, ...nestedNames] = this.listResourceNames(keyTokens);
    let config = topName === undefined ? undefined : context.config.resources?.[topName];
    for (const name of nestedNames) {
      config = config?.subresources?.[name];
    }
    return config;
  }

  /** The resource names along a resource's key tokens: `accounts`, then `cards`, and so on. */
  private listResourceNames(keyTokens: readonly string[]): string[] {
    return keyTokens.filter((_token, index) => index % 2 === 1);
  }
}
