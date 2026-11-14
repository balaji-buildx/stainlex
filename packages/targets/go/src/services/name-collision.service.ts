import {
  type IModelDefinition,
  type IResourceModel,
  ModelWireUse,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { goRootPackageScope, goTarget } from '../constants/go-target.constant.js';
import {
  listBodyFields,
  listRequestProperties,
  listWrittenMethods,
  listWrittenResources,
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
        .listRootDeclaredNames(surface)
        .map((name) => ({ scope: goRootPackageScope, name, source: 'the client' })),
      ...this.parts.constantFileService.listDeclaredNames(context),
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
    ];
  }

  /** A resource's service and constructor, and its methods' params structs. */
  private listResourceNames(resource: IResourceModel, context: IGoTypeContext): IGoDeclaredName[] {
    const { goNamingService, paramStructService } = this.parts;
    const { namingContext } = context;
    const source = `resource ${resource.name}`;
    return [
      { name: goNamingService.toServiceName(resource.name, namingContext), source },
      { name: goNamingService.toServiceConstructorName(resource.name, namingContext), source },
    ]
      .map((declared) => ({ ...declared, scope: goRootPackageScope }))
      .concat(
        listWrittenMethods(resource.methods)
          .filter((method) => listBodyFields(method).length > 0)
          .flatMap((method) =>
            paramStructService.listParamsStructNames(
              goNamingService.toParamsTypeName(resource.name, method.name, namingContext),
              listBodyFields(method).map(({ name }) => name),
              context,
              `method ${resource.name}.${method.name}`,
            ),
          ),
      );
  }

  /** A declared model's names, by what it is written as. */
  private listModelNames(definition: IModelDefinition, context: IGoTypeContext): IGoDeclaredName[] {
    const { responseTypeService, responseStructService, unionService } = this.parts;
    const kind = responseTypeService.toModelKind(definition, context);
    const type = definition.nonObjectType;
    const source = `model ${definition.name}`;
    if (kind === GoModelKind.enum && type?.kind === TypeReferenceKind.enum) {
      return responseStructService.listEnumNames(definition.name, type, context, source);
    }
    if (kind === GoModelKind.union && type?.kind === TypeReferenceKind.union) {
      return unionService.listUnionNames(`${definition.name}Union`, type, context, source);
    }
    return kind === GoModelKind.object ? this.listObjectModelNames(definition, context) : [];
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
            this.parts.goTypeService.toParamFormName(definition.name),
            listRequestProperties(definition.properties).map(({ wireName }) => wireName),
            context,
            `${source} (its params form)`,
          )),
    ];
  }
}
