import {
  type IMethodModel,
  type IModelDefinition,
  type IResourceModel,
  ModelWireUse,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { goMethodScopeNames } from '../constants/go-method-names.constant.js';
import { goPagedMethodScopeNames } from '../constants/go-pagination.constant.js';
import { findRawBody, goRawBodyArgumentName } from '../constants/go-raw-content.constant.js';
import {
  defaultGoClientName,
  goOptionsMemberName,
  goRootPackageScope,
  goSharedPackageScope,
  goTarget,
  resolveGoClientName,
} from '../constants/go-target.constant.js';
import {
  listParamsFields,
  listPathArguments,
  listWrittenMethods,
  listWrittenResources,
  toParamsArgumentName,
} from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import type { IGoDeclaredName } from '../interfaces/i-go-declared-name.js';
import type { IGoNameCollisionParts } from '../interfaces/i-go-name-collision-parts.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';

/**
 * Finds the names a v2 SDK would declare twice in one scope, so the shape finder refuses each
 * (`Unsupported/NotYetWritten`) and no SDK that cannot compile is written (P1; task 448 review,
 * I2).
 *
 * @remarks
 * - One check over every emitted identifier, each listed by the service that writes it: the root
 *   package's runtime files, `aliases.go` and client section; each resource's service and
 *   constructor; each response struct, enum, union and params struct, with their fields and
 *   methods; and the constant package.
 * - Two scopes per type are one in Go: a field and a method of one name clash, so both share
 *   `type X`. A union's marker method is listed on each variant's type.
 * - How Stainless names two clashing declarations apart is UNCONFIRMED (no pin shows a clash), so
 *   the clash is refused, never renamed.
 */
export class NameCollisionService {
  /**
   * @param parts - the services that write, and so name, each declaration.
   */
  constructor(private readonly parts: IGoNameCollisionParts) {}

  /**
   * Describes each name declared twice in one scope.
   *
   * @param context - the SDK model and its naming, on v2.
   * @returns one description per clashing name, in first-declaration order.
   */
  listCollisions(context: IGoTypeContext): string[] {
    const declarations = new Map<string, IGoDeclaredName[]>();
    for (const declared of this.listDeclaredNames(context)) {
      const key = `${declared.scope}\u0000${declared.name}`;
      declarations.set(key, [...(declarations.get(key) ?? []), declared]);
    }
    return [...declarations.values()].flatMap(([first, ...rest]) =>
      first === undefined || rest.length === 0
        ? []
        : [
            `the name ${first.name} in ${first.scope}, declared by ${[first, ...rest].map(({ source }) => source).join(' and ')}`,
          ],
    );
  }

  /** Every name the SDK declares, with its scope and source. */
  private listDeclaredNames(context: IGoTypeContext): IGoDeclaredName[] {
    const { surface } = context.namingContext;
    const resources = listWrittenResources(context.model.resources);
    const resourceNames = resources.map(({ name }) => name);
    return [
      ...this.parts.goRuntimeFilesService
        .listRootDeclaredNames(surface)
        .map((name) => ({ scope: goRootPackageScope, name, source: 'the runtime' })),
      ...this.parts.goClientFileService
        .listRootDeclaredNames(surface, resolveGoClientName(context.model.goTarget))
        .map((name) => ({ scope: goRootPackageScope, name, source: 'the client' })),
      ...this.listClientMemberNames(resources, context),
      ...this.parts.constantFileService.listDeclaredNames(context),
      ...this.parts.paginationSchemeService.listDeclaredNames(context),
      ...resources.flatMap((resource) => this.listResourceNames(resource, context)),
      ...context.model.models
        .filter(({ resourcePath, excludedTargets }) => {
          const [resourceName, ...rest] = resourcePath;
          return (
            rest.length === 0 &&
            resourceName !== undefined &&
            resourceNames.includes(resourceName) &&
            !excludedTargets.includes(goTarget)
          );
        })
        .flatMap((definition) => this.listModelNames(definition, context)),
      ...this.listSharedModelNames(context),
    ];
  }

  /**
   * The members of `type Client` (task 448 re-review, R2): its `Options` field and one field per
   * resource (`GoClientFileService`), and the runtime's methods on it, `Execute`, `Get`, `Post`,
   * `Put`, `Patch` and `Delete` (runtime/common/client.go:49-83). A resource named like one of them
   * would not compile, so it is refused.
   */
  private listClientMemberNames(
    resources: readonly IResourceModel[],
    context: IGoTypeContext,
  ): IGoDeclaredName[] {
    const { goClientFileService, goRuntimeFilesService } = this.parts;
    const { namingContext } = context;
    const scope = `type ${resolveGoClientName(context.model.goTarget)}`;
    return [
      { scope, name: goOptionsMemberName, source: 'the client' },
      ...goRuntimeFilesService
        .listRootMethodNames(namingContext.surface, defaultGoClientName)
        .map((name) => ({ scope, name, source: 'the runtime' })),
      ...resources.map((resource) => ({
        scope,
        name: goClientFileService.toClientFieldName(resource, context),
        source: `resource ${resource.name}`,
      })),
    ];
  }

  /**
   * The members of a resource's `type <X>Service` (task 448 re-review, R2): its `Options` field and
   * each method's Go name, once (two methods of one Go name are the shape finder's
   * `listMethodNameCollisions`). A method named `options` would not compile, so it is refused.
   */
  private listServiceMemberNames(
    resource: IResourceModel,
    context: IGoTypeContext,
  ): IGoDeclaredName[] {
    const { goNamingService } = this.parts;
    const { namingContext } = context;
    const scope = `type ${goNamingService.toServiceName(resource.name, namingContext)}`;
    const methods = listWrittenMethods(resource.methods).map((method) => ({
      scope,
      name: goNamingService.toMethodName(method.name, namingContext),
      source: `method ${resource.name}.${method.name}`,
    }));
    return [
      { scope, name: goOptionsMemberName, source: `resource ${resource.name}` },
      ...methods.filter(
        ({ name }, index) => methods.findIndex((method) => method.name === name) === index,
      ),
    ];
  }

  /** A resource's service and constructor, its members, and its methods' params structs. */
  private listResourceNames(resource: IResourceModel, context: IGoTypeContext): IGoDeclaredName[] {
    const { goNamingService, paramStructService } = this.parts;
    const { namingContext } = context;
    const source = `resource ${resource.name}`;
    return [
      { name: goNamingService.toServiceName(resource.name, namingContext), source },
      { name: goNamingService.toServiceConstructorName(resource.name, namingContext), source },
    ]
      .map((declared) => ({ ...declared, scope: goRootPackageScope }))
      .concat(this.listServiceMemberNames(resource, context))
      .concat(
        listWrittenMethods(resource.methods).flatMap((method) => {
          const struct = paramStructService.buildMethodParams(resource, method, context);
          return [
            ...this.listMethodScopeNames(resource, method, context),
            ...(struct === null
              ? []
              : paramStructService.listParamsStructNames(
                  struct,
                  context,
                  `method ${resource.name}.${method.name}`,
                )),
          ];
        }),
      );
  }

  /**
   * The names a v2 method's body sees (`GoServiceRenderer`, H:volume.go:46-60@8dd4897): the receiver
   * `r`, `ctx`, each path argument, a raw body (`findRawBody`, task 457), the params argument
   * (`body` or `query`), `opts`, the results `res` (with a response) and `err`, the local `path`,
   * and the packages the body calls. A path parameter or raw body named like any of them would not
   * compile, so it is refused (task 449 review, Q2).
   */
  private listMethodScopeNames(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoTypeContext,
  ): IGoDeclaredName[] {
    const { goNamingService, responseTypeService } = this.parts;
    const scope = `method ${resource.name}.${method.name}`;
    const hasResult = responseTypeService.toMethodResultType(method, context) !== null;
    const hasParams = listParamsFields(method).length > 0;
    const rawBody = findRawBody(method, context.namingContext.surface);
    return [
      ...[
        ...goMethodScopeNames,
        ...(method.pagination === null ? [] : goPagedMethodScopeNames),
      ].map((name) => ({ scope, name, source: 'the method' })),
      ...(hasResult ? [{ scope, name: 'res', source: 'the method' }] : []),
      ...listPathArguments(method).map(({ name, wireName }) => ({
        scope,
        name: goNamingService.toLocalName(name, context.namingContext),
        source: `path parameter ${wireName}`,
      })),
      ...(rawBody === null
        ? []
        : [
            {
              scope,
              name: goRawBodyArgumentName,
              source: `raw body ${rawBody.wireName}`,
            },
          ]),
      ...(hasParams
        ? [{ scope, name: toParamsArgumentName(method), source: 'the params argument' }]
        : []),
    ];
  }

  /**
   * The `$shared` models' names: each type in package `shared`, and again in the root package, which
   * aliases it (`SharedFileService`); the members stay in their own types.
   */
  private listSharedModelNames(context: IGoTypeContext): IGoDeclaredName[] {
    const sharedContext = { ...context, isSharedPackage: true };
    return this.parts.sharedFileService
      .listModels(context)
      .flatMap((definition) => this.listModelNames(definition, sharedContext))
      .flatMap((declared) =>
        declared.scope === goRootPackageScope
          ? [
              { ...declared, scope: goSharedPackageScope },
              { ...declared, source: `the alias of ${declared.source}` },
            ]
          : [declared],
      );
  }

  /** A declared model's names, by what it is written as. */
  private listModelNames(definition: IModelDefinition, context: IGoTypeContext): IGoDeclaredName[] {
    const { responseTypeService } = this.parts;
    const kind = responseTypeService.toModelKind(definition, context);
    return kind === GoModelKind.object
      ? this.listObjectModelNames(definition, context)
      : this.listNonObjectModelNames(definition, kind, context);
  }

  /** An enum's, open enum's or union's names; none for a model v2 does not write. */
  private listNonObjectModelNames(
    definition: IModelDefinition,
    kind: GoModelKind | null,
    context: IGoTypeContext,
  ): IGoDeclaredName[] {
    const { responseStructService, unionService } = this.parts;
    const type = definition.nonObjectType;
    const source = `model ${definition.name}`;
    if (kind === GoModelKind.openEnum) {
      return responseStructService.listOpenEnumNames(definition, context, source);
    }
    if (kind === GoModelKind.enum && type?.kind === TypeReferenceKind.enum) {
      return responseStructService.listEnumNames(definition.name, type, context, source);
    }
    return kind === GoModelKind.union && type?.kind === TypeReferenceKind.union
      ? unionService.listUnionNames(`${definition.name}Union`, type, context, source)
      : [];
  }

  /** An object model's response struct and params form names, by the sides that use it. */
  private listObjectModelNames(
    definition: IModelDefinition,
    context: IGoTypeContext,
  ): IGoDeclaredName[] {
    const { responseStructService } = this.parts;
    const source = `model ${definition.name}`;
    return [
      ...(definition.wireUse === ModelWireUse.request
        ? []
        : responseStructService.listStructNames(definition, context)),
      ...(definition.wireUse === ModelWireUse.response
        ? []
        : this.parts.paramStructService.listParamsStructNames(
            this.parts.paramStructService.buildParamForm(definition, context),
            context,
            `${source} (its params form)`,
          )),
    ];
  }
}
