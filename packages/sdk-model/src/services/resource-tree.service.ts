import type { IResourceConfig } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import {
  clientResourceName,
  reservedNamePrefix,
  sharedResourceName,
} from '../constants/reserved-resource-names.constant.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { IResourceTree } from '../interfaces/i-resource-tree.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { ResourceMappingService } from './resource-mapping.service.js';
import type { ResourceTreeReportService } from './resource-tree-report.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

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
 * - Refused with `Config/NotYetHonoured` (Error) rather than ignored: `models` declared under a
 *   sub-resource (F7 reads top-level models), a `$`-reserved name used as a sub-resource, and the
 *   keys a reserved resource cannot apply (`$client`: `subresources`, `description`, `custom`,
 *   `deprecated` and the type-name keys; `$shared`: `subresources`, `description`, `custom`, `skip`,
 *   `only` and `deprecated`) (UNCONFIRMED, D38).
 * - A conflicting method is left out before mapping, so it claims no type name and raises nothing
 *   of its own, and an alias of it is left out too.
 * - Each resource's excluded targets include its ancestors', and its methods' include its own.
 *
 * `ResourceTreeReportService` words and locates these findings; this service decides what is built.
 */
export class ResourceTreeService {
  /**
   * @param resourceTreeReportService - locates and reports what the tree leaves out or flags.
   * @param modelNamingService - names each resource's type prefix.
   * @param targetAttributeService - reads each resource's excluded targets and deprecation.
   * @param resourceMappingService - maps each resource's methods.
   */
  constructor(
    private readonly resourceTreeReportService: ResourceTreeReportService,
    private readonly modelNamingService: ModelNamingService,
    private readonly targetAttributeService: TargetAttributeService,
    private readonly resourceMappingService: ResourceMappingService,
  ) {}

  /**
   * Builds the resource tree of one config.
   *
   * @param context - the build context.
   * @returns the resources and the client's methods, in the config's source order.
   */
  buildTree(context: ISdkModelBuildContext): IResourceTree {
    const names = context.keyOrder.listChildNames(['resources']);
    this.resourceTreeReportService.reportReservedResources(context);
    const resourceNames = names.filter(
      (name) => name !== clientResourceName && name !== sharedResourceName,
    );
    const conflictingNames = this.resourceTreeReportService.reportConflicts(
      ['resources', clientResourceName],
      resourceNames,
      ['resources'],
      context,
    );
    return {
      resources: resourceNames
        .filter((name) => !conflictingNames.includes(name))
        .flatMap((name) => this.buildResource(['resources', name], [], context) ?? []),
      clientMethods:
        names.includes(clientResourceName) || this.hasSpecClientMethods(context)
          ? this.mapClientMethods(conflictingNames, context)
          : [],
    };
  }

  /**
   * Builds one resource and, recursively, its sub-resources.
   *
   * @returns the resource, or `null` when it is left out with a finding.
   */
  private buildResource(
    keyTokens: readonly string[],
    inheritedTargets: readonly string[],
    context: ISdkModelBuildContext,
  ): IResourceModel | null {
    const location = this.resourceTreeReportService.locate(keyTokens, context);
    if (!this.isBuildable(keyTokens, location, context)) {
      return null;
    }
    const config = this.findConfig(keyTokens, context);
    const excludedTargets = this.targetAttributeService.resolveExcludedTargets(
      config ?? {},
      inheritedTargets,
      location,
      context.collector,
    );
    const subresourceTokens = [...keyTokens, 'subresources'];
    const conflictingNames = this.resourceTreeReportService.reportConflicts(
      keyTokens,
      context.keyOrder.listChildNames(subresourceTokens),
      subresourceTokens,
      context,
    );
    const methods = this.resourceMappingService.mapMethods(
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
      methods,
      subresources: context.keyOrder
        .listChildNames(subresourceTokens)
        .filter((name) => !conflictingNames.includes(name))
        .flatMap(
          (name) =>
            this.buildResource([...subresourceTokens, name], excludedTargets, context) ?? [],
        ),
      excludedTargets,
      deprecation: this.targetAttributeService.resolveDeprecation(config?.deprecated),
      isCustom: config?.custom === true,
    };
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
    this.resourceTreeReportService.reportMethodNames(keyTokens, context);
    return this.resourceMappingService.mapMethods(
      {
        keyTokens,
        config,
        typePrefix: '',
        droppedMethodNames,
        excludedTargets: this.targetAttributeService.resolveExcludedTargets(
          config ?? {},
          [],
          this.resourceTreeReportService.locate(keyTokens, context),
          context.collector,
        ),
      },
      context,
    );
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
      this.resourceTreeReportService.refuse(
        keyTokens,
        `${name} is reserved at the top level of resources only, so this sub-resource is not generated`,
        context,
      );
      return false;
    }
    this.resourceTreeReportService.reportNotSnakeCase(name, location, context);
    this.resourceTreeReportService.reportMethodNames(keyTokens, context);
    if (isNested && context.keyOrder.listChildNames([...keyTokens, 'models']).length > 0) {
      this.resourceTreeReportService.refuse(
        [...keyTokens, 'models'],
        'models declared under a sub-resource are not read yet (F7), so they are not generated',
        context,
      );
    }
    return true;
  }

  /** Reports each method name of a resource that is not snake_case. */

  /** Reports a resource or method name that is not snake_case (Note); it is kept as written. */

  /** Reports every method under `$shared`, which holds models only (ruling M39). */

  /** Refuses each key a reserved resource sets but cannot apply. */

  /** Raises `Config/NotYetHonoured` (Error) for a key the SDK model reads but cannot build yet. */

  /**
   * Names a resource's type prefix from its own name and its ancestors' (F7).
   */
  private resolveTypePrefix(
    keyTokens: readonly string[],
    config: IResourceConfig | undefined,
    context: ISdkModelBuildContext,
  ): string {
    return this.modelNamingService.resolveTypePrefix(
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
