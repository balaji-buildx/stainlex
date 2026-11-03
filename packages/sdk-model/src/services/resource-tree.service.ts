import type { IResourceConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { IResourceTree } from '../interfaces/i-resource-tree.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { ResourceMappingService } from './resource-mapping.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/** The reserved resource whose methods sit directly on the client (F6). */
const clientResourceName = '$client';

/** The reserved resource that holds models shared across resources, and never methods (F6). */
const sharedResourceName = '$shared';

/**
 * The resource keys each reserved resource cannot apply, refused rather than ignored (P1):
 * `$client` is no resource class, and `$shared` holds models only.
 */
const unappliedKeysByReservedName: ReadonlyMap<string, readonly string[]> = new Map([
  [
    clientResourceName,
    [
      'subresources',
      'description',
      'custom',
      'deprecated',
      'standalone_api',
      'use_namespace_in_type_names',
    ],
  ],
  [sharedResourceName, ['subresources', 'description', 'custom', 'skip', 'only', 'deprecated']],
]);

/** The first character of a reserved resource name. */
const reservedNamePrefix = '$';

/** A snake_case name: lowercase words of letters and digits joined by single underscores. */
const snakeCasePattern = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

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
 */
export class ResourceTreeService {
  /**
   * @param keyPathService - writes the key path a finding sits on.
   * @param modelNamingService - names each resource's type prefix.
   * @param targetAttributeService - reads each resource's excluded targets and deprecation.
   * @param resourceMappingService - maps each resource's methods.
   */
  constructor(
    private readonly keyPathService: KeyPathService,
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
    for (const [reservedName, keyNames] of unappliedKeysByReservedName) {
      this.refuseUnappliedKeys(reservedName, keyNames, context);
    }
    this.reportSharedMethods(context);
    const resourceNames = names.filter(
      (name) => name !== clientResourceName && name !== sharedResourceName,
    );
    const conflictingNames = this.reportConflicts(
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
    const location = this.keyPathService.locateConfigKey(context.configDocument, keyTokens);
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
    const conflictingNames = this.reportConflicts(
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
    this.reportMethodNames(keyTokens, context);
    return this.resourceMappingService.mapMethods(
      {
        keyTokens,
        config,
        typePrefix: '',
        droppedMethodNames,
        excludedTargets: this.targetAttributeService.resolveExcludedTargets(
          config ?? {},
          [],
          this.keyPathService.locateConfigKey(context.configDocument, keyTokens),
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
      this.refuse(
        location,
        `${name} is reserved at the top level of resources only, so this sub-resource is not generated`,
        context,
      );
      return false;
    }
    this.reportNotSnakeCase(name, location, context);
    this.reportMethodNames(keyTokens, context);
    if (isNested && context.keyOrder.listChildNames([...keyTokens, 'models']).length > 0) {
      this.refuse(
        this.keyPathService.locateConfigKey(context.configDocument, [...keyTokens, 'models']),
        'models declared under a sub-resource are not read yet (F7), so they are not generated',
        context,
      );
    }
    return true;
  }

  /**
   * Reports each name a resource's methods share with the resources beside them, which would make
   * one shadow the other.
   *
   * @param methodOwnerTokens - the key tokens of the resource (or `$client`) the methods belong to.
   * @param resourceNames - the resource names beside them: its sub-resources, or the top level.
   * @param resourceParentTokens - the key tokens the resource names sit under, for the location.
   * @param context - the build context.
   * @returns the shared names, each reported once as `Resource/HasConflict`.
   */
  private reportConflicts(
    methodOwnerTokens: readonly string[],
    resourceNames: readonly string[],
    resourceParentTokens: readonly string[],
    context: ISdkModelBuildContext,
  ): string[] {
    const methodNames = context.keyOrder.listChildNames([...methodOwnerTokens, 'methods']);
    const conflictingNames = resourceNames.filter((name) => methodNames.includes(name));
    for (const name of conflictingNames) {
      context.collector.add({
        code: 'Resource/HasConflict',
        severity: DiagnosticSeverity.error,
        message: `The resource ${name} has the name of a method beside it, so neither is generated.`,
        location: this.keyPathService.locateConfigKey(context.configDocument, [
          ...resourceParentTokens,
          name,
        ]),
        target: null,
        fix: 'Rename the resource or the method.',
      });
    }
    return conflictingNames;
  }

  /** Reports each method name of a resource that is not snake_case. */
  private reportMethodNames(keyTokens: readonly string[], context: ISdkModelBuildContext): void {
    const methodsTokens = [...keyTokens, 'methods'];
    for (const methodName of context.keyOrder.listChildNames(methodsTokens)) {
      this.reportNotSnakeCase(
        methodName,
        this.keyPathService.locateConfigKey(context.configDocument, [...methodsTokens, methodName]),
        context,
      );
    }
  }

  /** Reports a resource or method name that is not snake_case (Note); it is kept as written. */
  private reportNotSnakeCase(
    name: string,
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): void {
    if (snakeCasePattern.test(name)) {
      return;
    }
    context.collector.add({
      code: 'Name/NotSnakeCase',
      severity: DiagnosticSeverity.note,
      message: `The name ${name} is not snake_case.`,
      location,
      target: null,
      fix: null,
    });
  }

  /** Reports every method under `$shared`, which holds models only (ruling M39). */
  private reportSharedMethods(context: ISdkModelBuildContext): void {
    const methodsTokens = ['resources', sharedResourceName, 'methods'];
    for (const methodName of context.keyOrder.listChildNames(methodsTokens)) {
      context.collector.add({
        code: 'Resource/SharedHasMethod',
        severity: DiagnosticSeverity.error,
        message: `${sharedResourceName} holds models only, so its method ${methodName} is not generated.`,
        location: this.keyPathService.locateConfigKey(context.configDocument, [
          ...methodsTokens,
          methodName,
        ]),
        target: null,
        fix: 'Move the method to a resource, or to $client to put it on the client.',
      });
    }
  }

  /** Refuses each key a reserved resource sets but cannot apply. */
  private refuseUnappliedKeys(
    reservedName: string,
    keyNames: readonly string[],
    context: ISdkModelBuildContext,
  ): void {
    const keyTokens = ['resources', reservedName];
    for (const keyName of context.keyOrder.listChildNames(keyTokens)) {
      if (keyNames.includes(keyName)) {
        this.refuse(
          this.keyPathService.locateConfigKey(context.configDocument, [...keyTokens, keyName]),
          `${keyName} does not apply to ${reservedName}, so it is ignored`,
          context,
        );
      }
    }
  }

  /** Raises `Config/NotYetHonoured` (Error) for a key the SDK model reads but cannot build yet. */
  private refuse(
    location: IDiagnosticLocation,
    reason: string,
    context: ISdkModelBuildContext,
  ): void {
    context.collector.add({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message: `${location.config?.keyPath ?? 'This key'} is not honoured yet: ${reason}.`,
      location,
      target: null,
      fix: null,
    });
  }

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
