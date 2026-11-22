import {
  ArrayFormat,
  type IGoTargetModel,
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  type IResourceModel,
  type ISdkModel,
  ModelWireUse,
  isParameterFilledBySdk,
  ParameterLocation,
  PrimitiveKind,
  RequestEncoding,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { goKeywords, goPackageNamePattern } from '../constants/go-keywords.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import type { IGoShapeFinderParts } from '../interfaces/i-go-shape-finder-parts.js';
import type { IGoNamingContext } from '../interfaces/i-go-naming-context.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import { isGoOptionNameTaken } from '../constants/go-taken-option-names.constant.js';
import { goTarget } from '../constants/go-target.constant.js';
import { listUnwrittenContentParts, withoutRawBody } from '../constants/go-raw-content.constant.js';
import {
  goShapeOwner,
  listWrittenMethods,
  listWrittenResources,
  writtenHttpMethods,
} from '../constants/go-written-scope.constant.js';

/**
 * Finds every shape of the SDK model the Go skeleton cannot write yet, so core reports each as
 * `Unsupported/NotYetWritten` and does not build the target (design §3C): a shape is written or
 * refused here, never dropped.
 *
 * @remarks
 * The skeleton (M4 task 326) writes top-level resources, their JSON methods with string path
 * arguments and a JSON body of primitives, declared object models of primitives, models and lists,
 * string client options and bearer authentication. Everything else is F23's M5 work. Behaviours the
 * client could carry but the skeleton does not write are Warnings instead
 * (`GoBehaviourWarningService`), because the SDK they leave out of is still complete.
 */
export class GoShapeFinderService {
  /**
   * @param parts - the type, naming, module path and surface services it asks.
   */
  constructor(private readonly parts: IGoShapeFinderParts) {}

  /**
   * Lists the shapes in model order: the package, the client, each written resource and its
   * methods, then each model.
   *
   * @param model - the SDK model.
   * @returns the shapes, each once.
   * @throws TargetConfigurationException (`Go/ConflictingSurfaceOptions`) when `code_style` and
   *   `enable_v2` name different surfaces, or (`Go/ModulePathConflict`) when the module path keys
   *   disagree.
   */
  listShapes(model: ISdkModel): IUnwritableShape[] {
    const resources = listWrittenResources(model.resources);
    const surface = this.parts.surfaceSelectionService.selectSurface(model.goTarget);
    const typeContext: IGoTypeContext = { model, namingContext: { casing: model.casing, surface } };
    return [
      ...this.listPackageShapes(model),
      ...this.listSurfaceShapes(model, surface),
      ...this.listClientShapes(model, surface),
      ...resources.flatMap((resource) => [
        ...this.listResourceShapes(resource, typeContext.namingContext),
        ...listWrittenMethods(resource.methods).flatMap((method) =>
          this.listMethodShapes(resource, method, typeContext),
        ),
      ]),
      ...model.models
        .filter(({ excludedTargets }) => !excludedTargets.includes(goTarget))
        .flatMap((definition) => this.listModelShapes(definition, resources, typeContext)),
      ...(surface === GoSurface.v2
        ? this.parts.nameCollisionService
            .listCollisions(typeContext)
            .map((description) => this.toShape(description, null, null))
        : []),
    ];
  }

  /** The package name and the module path, which the config must give or the production repository derive (F23). */
  private listPackageShapes(model: ISdkModel): IUnwritableShape[] {
    const modulePathShape = this.findModulePathShape(model.goTarget);
    const packageName = model.goTarget?.packageName;
    const isValidPackageName =
      packageName !== undefined &&
      goPackageNamePattern.test(packageName) &&
      !goKeywords.includes(packageName);
    return [
      ...(isValidPackageName
        ? []
        : [
            this.toShape(
              'a Go package name that is a Go identifier',
              null,
              'targets.go.package_name',
            ),
          ]),
      ...(modulePathShape === null ? [] : [modulePathShape]),
    ];
  }

  /**
   * The module path's shape: none resolves, because none of `module_path`,
   * `go_module_path_override` and `production_repo` gives one. The two keys disagreeing is not a
   * shape but `Go/ModulePathConflict`, which `resolveModulePath` throws (F23 acceptance 5).
   *
   * @throws TargetConfigurationException (`Go/ModulePathConflict`) when the two keys disagree.
   */
  private findModulePathShape(goTargetModel: IGoTargetModel | null): IUnwritableShape | null {
    return this.parts.modulePathService.resolveModulePath(goTargetModel) === null
      ? this.toShape(
          'a module path: set module_path, go_module_path_override or production_repo',
          null,
          'targets.go.options.go_module_path_override',
        )
      : null;
  }

  /**
   * What the surface options ask for that is not written yet (none when `targets.go` is absent),
   * and the `indices` query array format on v2: H's v2 `apiquery` panics when it builds that
   * format's encoder (H:internal/apiquery/encoder.go:305-306@8dd4897; `runtime/v2/internal/apiquery/encoder.go`
   * keeps the panic), so no SDK that could reach it is written.
   */
  private listSurfaceShapes(model: ISdkModel, surface: GoSurface): IUnwritableShape[] {
    const isIndicesOnV2 =
      surface === GoSurface.v2 && model.querySettings.arrayFormat === ArrayFormat.indices;
    const description = 'the indices query array format on v2, whose runtime encoder panics';
    return [
      ...(model.goTarget === null
        ? []
        : this.parts.surfaceSelectionService.listUnwrittenSelectionShapes(model.goTarget)),
      ...(isIndicesOnV2 ? [this.toShape(description, null, 'query_settings.array_format')] : []),
    ];
  }

  /** The client's methods, options, security and first environment. */
  private listClientShapes(model: ISdkModel, surface: GoSurface): IUnwritableShape[] {
    const { client } = model;
    const [firstEnvironment] = client.environments;
    const namingContext = { casing: model.casing, surface };
    return [
      ...listWrittenMethods(client.methods).map((method) =>
        this.toShape(`client method ${method.name}`, method.specPointer, null),
      ),
      ...client.options
        .filter(({ name }) =>
          isGoOptionNameTaken(this.parts.goNamingService.toExportedName(name, namingContext)),
        )
        .map(({ name }) =>
          this.toShape(
            `client option ${name}, whose name the runtime's RequestConfig or option package already takes`,
            null,
            `client_settings.opts.${name}`,
          ),
        ),
      ...client.options
        .filter(({ type }) => type !== PrimitiveKind.string)
        .map(({ name }) =>
          this.toShape(`client option ${name} of a non-string type`, null, 'client_settings.opts'),
        ),
      ...this.parts.goNamingService
        .listClientFunctionNameCollisions(client, namingContext)
        .map(({ description, configKeyPath }) => this.toShape(description, null, configKeyPath)),
      ...this.parts.goSecuritySchemeShapeService.listSchemeShapes(model),
      ...(client.isPerEndpointSecurity
        ? [this.toShape('per-endpoint security', null, 'settings.per_endpoint_security')]
        : []),
      ...(firstEnvironment === undefined || firstEnvironment.baseUrl.includes('{')
        ? [this.toShape('a client without a fixed first environment', null, 'environments')]
        : []),
    ];
  }

  /**
   * A resource's parts beyond its own methods, and methods that take one Go name, such as
   * `retrieve` and `get`, both `Get`: Go cannot declare both, and how Stainless names them apart is
   * UNCONFIRMED, so the pair is refused on both surfaces.
   */
  private listResourceShapes(
    resource: IResourceModel,
    namingContext: IGoNamingContext,
  ): IUnwritableShape[] {
    const configKeyPath = `resources.${resource.name}`;
    const parts = [
      ...this.parts.goNamingService
        .listMethodNameCollisions(listWrittenMethods(resource.methods), namingContext)
        .map(({ goName, methodNames }) => ({
          isPresent: true,
          what: `methods ${methodNames.join(' and ')}, both written as ${goName}`,
        })),
      { isPresent: resource.subresources.length > 0, what: 'sub-resources' },
      { isPresent: resource.webSocketMethod !== null, what: 'a WebSocket method' },
      { isPresent: resource.webhookUnwrapMethods.length > 0, what: 'webhook-unwrap methods' },
      { isPresent: resource.isCustom, what: 'a custom resource' },
    ];
    return parts
      .filter(({ isPresent }) => isPresent)
      .map(({ what }) => this.toShape(`resource ${resource.name}: ${what}`, null, configKeyPath));
  }

  /** One method's verb, streaming, pagination, response and parameters; a paged method's response is its page's. */
  private listMethodShapes(
    resource: IResourceModel,
    method: IMethodModel,
    typeContext: IGoTypeContext,
  ): IUnwritableShape[] {
    const subject = `method ${resource.name}.${method.name}`;
    const { surface } = typeContext.namingContext;
    const hasResultType = this.toMethodResultType(method, typeContext) !== undefined;
    const problems = [
      ...(writtenHttpMethods.has(method.httpMethod) ? [] : [`the ${method.httpMethod} verb`]),
      ...(method.streaming === null ? [] : ['streaming']),
      ...this.parts.paginationSchemeService.listUnwrittenMethodParts(method, typeContext),
      ...listUnwrittenContentParts(method, surface, hasResultType),
      ...this.listUnwrittenParameters(resource, withoutRawBody(method, surface), typeContext),
    ];
    return problems.map((problem) =>
      this.toShape(`${subject}: ${problem}`, method.specPointer, null),
    );
  }

  /** A method's result type by the surface's rule: v1 through `V1TypeService`. */
  private toMethodResultType(
    method: IMethodModel,
    typeContext: IGoTypeContext,
  ): string | null | undefined {
    return typeContext.namingContext.surface === GoSurface.v1
      ? this.parts.v1TypeService.toMethodResultType(method, typeContext)
      : this.parts.responseTypeService.toMethodResultType(method, typeContext);
  }

  /**
   * The parameters a method's surface does not write: on v2 `ParamTypeService`'s rule (task 449),
   * on v1 a positional string path argument or a JSON body field of a type v1 writes.
   */
  private listUnwrittenParameters(
    resource: IResourceModel,
    method: IMethodModel,
    typeContext: IGoTypeContext,
  ): string[] {
    const paramsTypeName = this.parts.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      typeContext.namingContext,
    );
    if (typeContext.namingContext.surface === GoSurface.v2) {
      return this.parts.paramTypeService.listUnwrittenMethodParams(
        method,
        paramsTypeName,
        typeContext,
      );
    }
    return method.parameters
      .filter((parameter) => !isParameterFilledBySdk(parameter))
      .filter(({ excludedTargets }) => !excludedTargets.includes(goTarget))
      .filter(
        (parameter) => !this.isWrittenV1Parameter(method, parameter, paramsTypeName, typeContext),
      )
      .map(({ wireName, location }) => `${location} parameter ${wireName}`);
  }

  /** Whether v1 writes a parameter: a positional string path argument, or a JSON body field. */
  private isWrittenV1Parameter(
    method: IMethodModel,
    parameter: IParameterModel,
    paramsTypeName: string,
    typeContext: IGoTypeContext,
  ): boolean {
    if (parameter.isClientManaged) {
      return false;
    }
    if (parameter.location === ParameterLocation.path) {
      return (
        parameter.isPositional &&
        this.parts.goTypeService.toParamsFieldType(parameter.type, true) === 'string'
      );
    }
    if (parameter.location === ParameterLocation.query) {
      const { v1TypeService } = this.parts;
      return v1TypeService.isWrittenQueryField(method, parameter, paramsTypeName, typeContext);
    }
    return (
      parameter.location === ParameterLocation.body &&
      method.requestEncoding === RequestEncoding.json &&
      !parameter.isPositional &&
      this.parts.v1TypeService.toParamsFieldType(
        parameter.type,
        paramsTypeName,
        parameter.name,
        typeContext,
      ) !== null
    );
  }

  /** A model the writer declares: a plain object of written types in a written top-level resource. */
  private listModelShapes(
    definition: IModelDefinition,
    resources: readonly IResourceModel[],
    typeContext: IGoTypeContext,
  ): IUnwritableShape[] {
    const subject = `model ${definition.name}`;
    const problems = [
      ...this.parts.sharedFileService.listPlacementProblems(definition, resources, typeContext),
      ...(typeContext.namingContext.surface === GoSurface.v1
        ? this.listUnwrittenV1ModelParts(definition, typeContext)
        : this.listUnwrittenV2ModelParts(definition, typeContext)),
    ];
    return problems.map((problem) =>
      this.toShape(`${subject}: ${problem}`, definition.specPointer, null),
    );
  }

  /**
   * What v2 cannot write of a model (task 448): its response side (`ResponseTypeService`), and the
   * params form of an object model requests use (`ParamTypeService`).
   */
  private listUnwrittenV2ModelParts(
    definition: IModelDefinition,
    typeContext: IGoTypeContext,
  ): string[] {
    const { responseTypeService, paramTypeService } = this.parts;
    const isParamFormRefused =
      definition.wireUse !== ModelWireUse.response &&
      responseTypeService.toModelKind(definition, typeContext) === GoModelKind.object &&
      !paramTypeService.isWrittenParamForm(definition, typeContext);
    return [
      ...responseTypeService.listUnwrittenModelParts(definition, typeContext),
      ...(isParamFormRefused ? ['its params form'] : []),
    ];
  }

  /**
   * What v1 cannot write of a model: anything but a plain object of written types, a string enum,
   * or a union `V1TypeService` writes.
   */
  private listUnwrittenV1ModelParts(
    definition: IModelDefinition,
    typeContext: IGoTypeContext,
  ): string[] {
    const kind = this.parts.v1TypeService.resolveModelKind(definition, typeContext);
    if (kind === null) {
      return [
        definition.nonObjectType?.kind === TypeReferenceKind.enum
          ? 'an enum v1 does not write: not a string enum, renamed or nominal, or a value with no observed Go name (ON-50)'
          : 'not a plain object, a string enum or a union of primitives and models',
      ];
    }
    return kind === GoModelKind.object
      ? this.parts.v1TypeService
          .listUnwrittenProperties(definition, typeContext)
          .map((wireName) => `property ${wireName}`)
      : [];
  }

  /**
   * Builds one shape of the kind the skeleton refuses.
   *
   * @param description - what it is, naming its subject.
   * @param specPointer - its spec node, or `null`.
   * @param configKeyPath - the config key that makes it, or `null`.
   * @returns the shape, owned by F23 in M5.
   */
  private toShape(
    description: string,
    specPointer: string | null,
    configKeyPath: string | null,
  ): IUnwritableShape {
    return {
      kind: UnwritableShapeKind.outsideSkeleton,
      specPointer,
      configKeyPath,
      owner: goShapeOwner,
      description,
    };
  }
}
