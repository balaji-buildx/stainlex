import {
  type IClientModel,
  type IHeaderEntryModel,
  type IMethodModel,
  type IModelDefinition,
  type IResourceModel,
  type ISdkModel,
  ModelWireUse,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type ITargetInspection,
  type ITargetWarning,
  type IUnwritableShape,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { isWritablePythonName } from '../constants/python-identifier.constant.js';
import { pythonSkeletonOwner } from '../constants/python-target.constant.js';
import { findShadowingParameterError } from '../constants/request-options.constant.js';
import { listWebhookKeyOptionNames } from '../constants/webhook-method.constant.js';
import {
  behaviourNotWrittenCode,
  skeletonOmittedBehaviours,
} from '../constants/skeleton-omitted-behaviours.constant.js';
import {
  methodScopeRules,
  optionScopeRules,
  resourceScopeRules,
  webhookKeyOptionScopeRules,
} from '../constants/unwritable-shape-rules.constant.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IMethodScopeContext } from '../interfaces/i-method-scope-context.js';
import type { IPythonScopeParts } from '../interfaces/i-python-scope-parts.js';
import type { IScopeRule } from '../interfaces/i-scope-rule.js';
import type { IShapeSubject } from '../interfaces/i-shape-subject.js';

/**
 * Finds every shape of the SDK model the Python writer does not write (M5a task 417, replacing the
 * walking skeleton's scope check of M4 task 325), so each is reported as `Unsupported/NotYetWritten`
 * and the target is not built rather than written without it (P1, design §3C), and raises the
 * catalogued `Python/*` codes whose trigger the diagnostics catalogue documents.
 *
 * @remarks
 * - The writer writes a client behind one or more environments and its credentials (bearer, basic,
 *   API keys in a header or the query, OAuth2 client credentials; task 414), its other string
 *   options, default headers and the options sent in a header (task 435), top-level resources of
 *   the methods `ResourceMethodService` writes (paginated ones included, task 434: a method whose
 *   scheme is refused is refused through its scheme alone), the pagination schemes
 *   `PaginationSchemeService` reads, the webhooks `WebhookScopeService` admits (task 416), and declared models. Everything else
 *   is refused here, one shape per subject and reason, with the kind `notYetWritten`. The checks are
 *   allow-lists: a field the writer does not know of is refused through the subject that holds it,
 *   never passed over. A writer service's refusal keeps that service's own reason, so what is
 *   refused is exactly what the writer would throw on.
 * - The owner is F22 (M5) for a shape M5a still has to write, and phase 3 for what design §5
 *   re-owns (the webhook and WebSocket shapes, `WebhookScopeService`).
 * - `Python/NameNotAllowed` (Note) for a model named `False`, `None` or `True`, refused beside it
 *   because its renaming rule is UNCONFIRMED; `Python/RequestParamShadowsDefault` (Error) for a
 *   parameter named after a request option, refused beside it by `ResourceMethodPartsService`
 *   because the renaming rule is UNCONFIRMED. The other `Python/*` codes have no documented trigger
 *   and stay unraised.
 */
export class PythonUnwritableShapeFinder {
  /**
   * @param parts - the layout and naming, and the model, params and method writers it runs.
   */
  constructor(private readonly parts: IPythonScopeParts) {}

  /**
   * Inspects the SDK model in one pass.
   *
   * @param model - the SDK model.
   * @returns the refused shapes, the package first (alone, when it has none), then the client, the
   *   resources and their methods in config order, then the models; and the findings: one
   *   `Unsupported/BehaviourNotWritten` Warning per behaviour the writer always leaves out
   *   (`skeletonOmittedBehaviours`, ruling ON-25), then the `Python/NameNotAllowed` Notes in model
   *   order, then the `Python/RequestParamShadowsDefault` Errors in method order. A package shape
   *   comes with the behaviour Warnings alone, as nothing is located without the package.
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
      warnings: [
        ...warnings,
        ...this.listNameNotes(model),
        ...this.listShadowingParameterErrors(model),
      ],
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

  /** Refuses the client settings, options and security schemes the writer does not write. */
  private findClientShapes(model: ISdkModel): IUnwritableShape[] {
    const { client } = model;
    const keyOptionNames = listWebhookKeyOptionNames(model);
    return [
      ...this.findClientSettingShapes(model, client),
      ...client.options.flatMap((option) =>
        this.applyRules(
          keyOptionNames.has(option.name) ? webhookKeyOptionScopeRules : optionScopeRules,
          option,
          this.toConfigSubject(
            `client option ${option.name}`,
            `client_settings.opts.${option.name}`,
          ),
        ),
      ),
      ...this.parts.clientAuthService
        .findUnwritableSchemes(client)
        .map(({ subject, reason }) => this.toShape(subject, reason)),
    ];
  }

  /** Refuses the client-wide settings the writer does not write, each at its config key. */
  private findClientSettingShapes(model: ISdkModel, client: IClientModel): IUnwritableShape[] {
    const settingRules: ReadonlyArray<[boolean, string, string]> = [
      [client.environments.length === 0, 'no environment', 'environments'],
      [
        client.environments.some(({ baseUrl }) => baseUrl.includes('{')),
        'server variables',
        'environments',
      ],
      [
        this.parts.pythonLayoutService.listWrittenMethods(client.methods).length > 0,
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
        this.parts.paginationSchemeService.resolveScheme(scheme, model.casing);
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

  /** Refuses the resources and methods the writer does not write. */
  private findResourceShapes(model: ISdkModel): IUnwritableShape[] {
    const context: IMethodScopeContext = {
      modelsByName: this.parts.modelFileService.mapModelsByName(model),
      arrayFormat: model.multipartSettings.arrayFormat,
      isPerEndpointSecurity: model.client.isPerEndpointSecurity,
      hasIdempotencyHeader: model.client.idempotencyHeader !== null,
      casing: model.casing,
    };
    return [
      ...this.parts.webhookScopeService.findShapes(model),
      ...this.findHttpResourceShapes(model, context),
    ];
  }

  /** Refuses the HTTP resources' shapes and their methods'. */
  private findHttpResourceShapes(
    model: ISdkModel,
    context: IMethodScopeContext,
  ): IUnwritableShape[] {
    return this.parts.pythonLayoutService
      .listWrittenResources(model)
      .flatMap(({ resource }) => [
        ...this.applyRules(
          resourceScopeRules,
          resource,
          this.toConfigSubject(`resource ${resource.name}`, `resources.${resource.name}`),
        ),
        ...this.parts.pythonLayoutService
          .listWrittenMethods(resource.methods)
          .flatMap((method) => this.findMethodShapes(resource, method, context)),
      ]);
  }

  /**
   * Refuses one method's shapes: its own rules, a response model the writer does not write, and, when
   * none of those refuses it, whatever writing the method and its params module throws on (task
   * 410), so what is refused is exactly what the writer would throw on.
   */
  private findMethodShapes(
    resource: IResourceModel,
    method: IMethodModel,
    context: IMethodScopeContext,
  ): IUnwritableShape[] {
    const subject: IShapeSubject = {
      description: `method ${resource.name}.${method.name}`,
      specPointer: method.specPointer,
      configKeyPath: null,
    };
    const { responseType } = method;
    const isResponseModelWritten =
      responseType?.kind !== TypeReferenceKind.model || context.modelsByName.has(responseType.name);
    const shapes = [
      ...this.applyRules(methodScopeRules, method, subject),
      ...(isResponseModelWritten
        ? []
        : [this.toShape(subject, 'a response model excluded from Python')]),
    ];
    if (shapes.length > 0) {
      return shapes;
    }
    const reason = this.findUnwritableMethodReason(method, context, resource.defaultHeaders);
    return reason === null ? [] : [this.toShape(subject, reason)];
  }

  /**
   * Writes a method, sync, and its params module, and says why either cannot be written.
   *
   * @param resourceHeaders - the headers the method's resource sends on every request.
   * @returns the first reason, or `null` when both are written.
   */
  private findUnwritableMethodReason(
    method: IMethodModel,
    context: IMethodScopeContext,
    resourceHeaders: readonly IHeaderEntryModel[],
  ): string | null {
    try {
      this.parts.resourceMethodService.renderMethod(method, {
        ...context,
        isAsync: false,
        resourceHeaders,
      });
      if (method.paramsTypeName !== null) {
        this.parts.paramsFileService.buildParamsModule(method, context.modelsByName);
      }
      return null;
    } catch (error) {
      if (error instanceof UnwritableSdkModelException) {
        return error.reason;
      }
      throw error;
    }
  }

  /**
   * Refuses the models the writer cannot write, a model named after a keyword
   * (`PythonNamingService.findNameNote`), and a model whose file another already takes.
   *
   * @remarks
   * Each model is written, side by side as its `wireUse` asks, by `ModelFileService`; the reason of
   * any `UnwritableSdkModelException` becomes the shape, so what is refused is exactly what the
   * writer would throw on (task 409).
   */
  private findModelShapes(model: ISdkModel): IUnwritableShape[] {
    const modelsByName = this.parts.modelFileService.mapModelsByName(model);
    const models = [...modelsByName.values()];
    return models.flatMap((definition, index) => {
      const subject: IShapeSubject = {
        description: `model ${definition.name}`,
        specPointer: definition.specPointer,
        configKeyPath: null,
      };
      const firstIndex = models.findIndex(
        ({ name }) =>
          this.parts.pythonNamingService.toModuleName(name) ===
          this.parts.pythonNamingService.toModuleName(definition.name),
      );
      const reasons = this.findUnwritableReasons(definition, modelsByName);
      const nameNote = this.parts.pythonNamingService.findNameNote(definition.name, null);
      return [
        ...reasons.map((reason) => this.toShape(subject, reason)),
        ...(nameNote === null
          ? []
          : [this.toShape(subject, 'a Python keyword, whose renaming rule is UNCONFIRMED')]),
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
        this.parts.modelFileService.buildModelModule(definition, modelsByName, side);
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
   * Lists the `Python/NameNotAllowed` Notes of the written models, each beside its model's refusal.
   *
   * @param model - the SDK model.
   * @returns the Notes, in model order.
   */
  private listNameNotes(model: ISdkModel): ITargetWarning[] {
    return [...this.parts.modelFileService.mapModelsByName(model).values()].flatMap(
      ({ name, specPointer }) => {
        const note = this.parts.pythonNamingService.findNameNote(name, specPointer);
        return note === null ? [] : [note];
      },
    );
  }

  /**
   * Lists the `Python/RequestParamShadowsDefault` Errors of the written methods: one per method with
   * a parameter named after a request option (`findShadowingParameterError`), located at the parameter,
   * each beside its method's refusal.
   *
   * @param model - the SDK model.
   * @returns the Errors, in resource and method order.
   */
  private listShadowingParameterErrors(model: ISdkModel): ITargetWarning[] {
    const { pythonLayoutService } = this.parts;
    const hasIdempotencyHeader = model.client.idempotencyHeader !== null;
    return pythonLayoutService.listWrittenResources(model).flatMap(({ resource }) =>
      pythonLayoutService.listWrittenMethods(resource.methods).flatMap((method) => {
        const error = findShadowingParameterError(resource.name, method, hasIdempotencyHeader);
        return error === null ? [] : [error];
      }),
    );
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
      kind: UnwritableShapeKind.notYetWritten,
      specPointer: subject.specPointer,
      configKeyPath: subject.configKeyPath,
      owner: pythonSkeletonOwner,
      description: `${subject.description}: ${reason}`,
    };
  }
}
