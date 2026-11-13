import {
  type IClientModel,
  type IMethodModel,
  type IModelDefinition,
  type ISdkModel,
  ModelWireUse,
  SecuritySchemeKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type ITargetInspection,
  type IUnwritableShape,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { isWritablePythonName } from '../constants/python-identifier.constant.js';
import { pythonSkeletonOwner } from '../constants/python-target.constant.js';
import {
  behaviourNotWrittenCode,
  skeletonOmittedBehaviours,
} from '../constants/skeleton-omitted-behaviours.constant.js';
import {
  methodScopeRules,
  optionScopeRules,
  resourceScopeRules,
} from '../constants/skeleton-scope-rules.constant.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IMethodScopeContext } from '../interfaces/i-method-scope-context.js';
import type { IScopeRule } from '../interfaces/i-scope-rule.js';
import type { IShapeSubject } from '../interfaces/i-shape-subject.js';
import type { ModelFileService } from './model-file.service.js';
import type { PaginationSchemeService } from './pagination-scheme.service.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Finds every shape of the SDK model the Python walking skeleton does not write (M4 task 325), so
 * each is reported as `Unsupported/NotYetWritten` and the target is not built rather than written
 * without it (P1, design §3C).
 *
 * @remarks
 * The skeleton writes one subset: a client behind one environment and required bearer credentials,
 * top-level resources of GET methods with string path parameters, and declared models of scalar
 * fields. Everything else is refused here, one shape per subject and reason, with the kind
 * `outsideSkeleton` and the owner F22 (M5). The checks are allow-lists: a field the skeleton does not
 * know of is refused through the subject that holds it, never passed over.
 */
export class PythonSkeletonScopeService {
  /**
   * @param pythonLayoutService - lists the resources, methods and models the skeleton writes.
   * @param pythonNamingService - names each model's module, to find two that clash.
   * @param modelFileService - writes each model, so a model it cannot write is refused by the code
   *   that would write it, not by a second list of rules.
   * @param paginationSchemeService - reads each pagination scheme, so a scheme no observed page covers
   *   is refused by the code that would write its page.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly pythonNamingService: PythonNamingService,
    private readonly modelFileService: ModelFileService,
    private readonly paginationSchemeService: PaginationSchemeService,
  ) {}

  /**
   * Inspects the SDK model in one pass.
   *
   * @param model - the SDK model.
   * @returns the refused shapes, the package first (alone, when it has none), then the client, the
   *   resources and their methods in config order, then the models; and one
   *   `Unsupported/BehaviourNotWritten` Warning per behaviour the skeleton always leaves out
   *   (`skeletonOmittedBehaviours`, ruling ON-25).
   */
  inspect(model: ISdkModel): ITargetInspection {
    const warnings = skeletonOmittedBehaviours.map((description) => ({
      code: behaviourNotWrittenCode,
      specPointer: null,
      description,
    }));
    const packageShapes = this.findPackageShapes(model);
    if (packageShapes.length > 0) {
      return { shapes: packageShapes, warnings };
    }
    return {
      shapes: [
        ...this.findClientShapes(model),
        ...this.findPaginationShapes(model),
        ...this.findResourceShapes(model),
        ...this.findModelShapes(model),
      ],
      warnings,
    };
  }

  /** Refuses a missing package name, or one Python cannot import as it is. */
  private findPackageShapes(model: ISdkModel): IUnwritableShape[] {
    const packageName = model.pythonTarget?.packageName;
    if (packageName === undefined) {
      const subject = this.toConfigSubject('the package', 'targets.python');
      return [this.toShape(subject, 'targets.python.package_name is not set')];
    }
    if (isWritablePythonName(packageName)) {
      return [];
    }
    const subject = this.toConfigSubject(`package ${packageName}`, 'targets.python.package_name');
    return [this.toShape(subject, 'a name that is no snake_case Python identifier')];
  }

  /** Refuses the client settings, options and security schemes the skeleton does not write. */
  private findClientShapes(model: ISdkModel): IUnwritableShape[] {
    const { client } = model;
    return [
      ...this.findClientSettingShapes(model, client),
      ...client.options.flatMap((option) =>
        this.applyRules(
          optionScopeRules,
          option,
          this.toConfigSubject(
            `client option ${option.name}`,
            `client_settings.opts.${option.name}`,
          ),
        ),
      ),
      ...client.securitySchemes
        .filter(({ kind }) => kind !== SecuritySchemeKind.bearer)
        .map((scheme) =>
          this.toShape(
            {
              description: `security scheme ${scheme.name}`,
              specPointer: scheme.specPointer,
              configKeyPath: null,
            },
            'not a bearer scheme',
          ),
        ),
    ];
  }

  /** Refuses the client-wide settings the skeleton does not write, each at its config key. */
  private findClientSettingShapes(model: ISdkModel, client: IClientModel): IUnwritableShape[] {
    const settingRules: ReadonlyArray<[boolean, string, string]> = [
      [client.environments.length !== 1, 'more or fewer than one environment', 'environments'],
      [
        client.environments.some(({ baseUrl }) => baseUrl.includes('{')),
        'server variables',
        'environments',
      ],
      [
        client.options.length !== 1 || client.securitySchemes.length !== 1,
        'other than one credential option for one security scheme',
        'client_settings.opts',
      ],
      [client.defaultHeaders.length > 0, 'default headers', 'client_settings.default_headers'],
      [client.idempotencyHeader !== null, 'an idempotency header', 'client_settings.idempotency'],
      [
        this.pythonLayoutService.listWrittenMethods(client.methods).length > 0,
        'client methods',
        'resources.$client',
      ],
      [model.packageConstants.length > 0, 'package constants', 'constants.package'],
    ];
    return settingRules
      .filter(([isRefused]) => isRefused)
      .map(([, reason, configKeyPath]) =>
        this.toShape(this.toConfigSubject('the client', configKeyPath), reason),
      );
  }

  /**
   * Refuses each pagination scheme no observed page covers, at its config key. The reason is the
   * one `PaginationSchemeService` throws, so what is refused is exactly what the writer would throw on.
   */
  private findPaginationShapes(model: ISdkModel): IUnwritableShape[] {
    return model.paginationSchemes.flatMap((scheme, index) => {
      try {
        this.paginationSchemeService.resolveScheme(scheme, model.casing);
        return [];
      } catch (error) {
        if (error instanceof UnwritableSdkModelException) {
          return [
            this.toShape(
              this.toConfigSubject(`pagination scheme ${scheme.name}`, `pagination[${index}]`),
              error.reason,
            ),
          ];
        }
        throw error;
      }
    });
  }

  /** Refuses the resources and methods the skeleton does not write. */
  private findResourceShapes(model: ISdkModel): IUnwritableShape[] {
    const context: IMethodScopeContext = {
      schemeNames: model.client.securitySchemes.map(({ name }) => name).sort(),
      writtenModelNames: this.pythonLayoutService.listWrittenModels(model).map(({ name }) => name),
    };
    return this.pythonLayoutService
      .listWrittenResources(model)
      .flatMap(({ resource }) => [
        ...this.applyRules(
          resourceScopeRules,
          resource,
          this.toConfigSubject(`resource ${resource.name}`, `resources.${resource.name}`),
        ),
        ...this.pythonLayoutService
          .listWrittenMethods(resource.methods)
          .flatMap((method) => this.findMethodShapes(resource.name, method, context)),
      ]);
  }

  /**
   * Refuses one method's shapes: its own rules, a security requirement other than every credential
   * the client sends, and a response model the skeleton does not write.
   */
  private findMethodShapes(
    resourceName: string,
    method: IMethodModel,
    context: IMethodScopeContext,
  ): IUnwritableShape[] {
    const subject: IShapeSubject = {
      description: `method ${resourceName}.${method.name}`,
      specPointer: method.specPointer,
      configKeyPath: null,
    };
    const requiredSchemeLists = method.securityAlternatives.map((alternative) =>
      alternative
        .map(({ schemeName }) => schemeName)
        .sort()
        .join(),
    );
    const isEverySchemeSent =
      requiredSchemeLists.length === 1 && requiredSchemeLists[0] === context.schemeNames.join();
    const { responseType } = method;
    const isResponseModelWritten =
      responseType?.kind !== TypeReferenceKind.model ||
      context.writtenModelNames.includes(responseType.name);
    return [
      ...this.applyRules(methodScopeRules, method, subject),
      ...(isEverySchemeSent
        ? []
        : [this.toShape(subject, 'security other than every credential the client has')]),
      ...(isResponseModelWritten
        ? []
        : [this.toShape(subject, 'a response model excluded from Python')]),
    ];
  }

  /**
   * Refuses the models the writer cannot write, and a model whose file another already takes.
   *
   * @remarks
   * Each model is written, side by side as its `wireUse` asks, by `ModelFileService`; the reason of
   * any `UnwritableSdkModelException` becomes the shape, so what is refused is exactly what the
   * writer would throw on (task 409).
   */
  private findModelShapes(model: ISdkModel): IUnwritableShape[] {
    const modelsByName = this.modelFileService.mapModelsByName(model);
    const models = [...modelsByName.values()];
    return models.flatMap((definition, index) => {
      const subject: IShapeSubject = {
        description: `model ${definition.name}`,
        specPointer: definition.specPointer,
        configKeyPath: null,
      };
      const firstIndex = models.findIndex(
        ({ name }) =>
          this.pythonNamingService.toModuleName(name) ===
          this.pythonNamingService.toModuleName(definition.name),
      );
      const reasons = this.findUnwritableReasons(definition, modelsByName);
      return [
        ...reasons.map((reason) => this.toShape(subject, reason)),
        ...(firstIndex === index ? [] : [this.toShape(subject, 'a module name another model has')]),
      ];
    });
  }

  /**
   * Writes each side of a model the wire uses and collects why it cannot be written.
   *
   * @returns the distinct reasons, the response side's first; none when it is written. A side stops
   *   at its first refusal, so a model with several unwritable shapes reports one per side and run
   *   (the deleted rule list reported each).
   */
  private findUnwritableReasons(
    definition: IModelDefinition,
    modelsByName: ReadonlyMap<string, IModelDefinition>,
  ): string[] {
    const sides = [
      ...(definition.wireUse === ModelWireUse.request ? [] : [PythonTypeSide.model]),
      ...(definition.wireUse === ModelWireUse.response ? [] : [PythonTypeSide.params]),
    ];
    const reasons = sides.flatMap((side) => {
      try {
        this.modelFileService.buildModelModule(definition, modelsByName, side);
        return [];
      } catch (error) {
        if (error instanceof UnwritableSdkModelException) {
          return [error.reason];
        }
        throw error;
      }
    });
    return [...new Set(reasons)];
  }

  /**
   * Applies one subject's rules.
   *
   * @returns one shape per rule that refuses the subject, in rule order.
   */
  private applyRules<TSubject>(
    rules: ReadonlyArray<IScopeRule<TSubject>>,
    subject: TSubject,
    shapeSubject: IShapeSubject,
  ): IUnwritableShape[] {
    return rules
      .filter((rule) => rule.isRefused(subject))
      .map(({ reason }) => this.toShape(shapeSubject, reason));
  }

  /** A subject only the config makes, located at one key. */
  private toConfigSubject(description: string, configKeyPath: string): IShapeSubject {
    return { description, specPointer: null, configKeyPath };
  }

  /** Describes one refused shape. */
  private toShape(subject: IShapeSubject, reason: string): IUnwritableShape {
    return {
      kind: UnwritableShapeKind.outsideSkeleton,
      specPointer: subject.specPointer,
      configKeyPath: subject.configKeyPath,
      owner: pythonSkeletonOwner,
      description: `${subject.description}: ${reason}`,
    };
  }
}
