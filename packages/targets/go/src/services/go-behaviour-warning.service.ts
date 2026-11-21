import {
  type IClientModel,
  type IClientOptionModel,
  type IModelDefinition,
  type IPropertyModel,
  type IResourceModel,
  type ISdkModel,
  ModelWireUse,
  retryDefaults,
  SecuritySchemeKind,
  timeoutDefaultMs,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { ITargetWarning } from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import {
  goShapeOwner,
  listBodyFields,
  listRequestProperties,
  listResponseProperties,
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoBehaviourWarningParts } from '../interfaces/i-go-behaviour-warning-parts.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoV1EnumUse } from '../interfaces/i-go-v1-enum-use.js';

/** The catalogued Warning a behaviour the skeleton does not write raises (F4; M4 task 326). */
const behaviourNotWrittenCode = 'Unsupported/BehaviourNotWritten';

/**
 * Lists the client behaviours the SDK model asks for that the Go skeleton does not write yet, each
 * as an `Unsupported/BehaviourNotWritten` Warning, so none is dropped silently (P1) while the SDK is
 * still built; and, on v1, the `Go/NameNotAllowed` findings (`listNameNotes`).
 *
 * @remarks
 * Each is a behaviour of a request the SDK sends, not part of its API: an option's transport,
 * default and server variable, an environment URL with a server variable, a credential of a non-bearer scheme (task 458), the idempotency header, default
 * headers, request defaults, a non-default timeout or retry policy, omitted Stainless headers, and
 * deprecations. How a Go SDK writes each is F23's M5 work. The Go runtime's own defaults already match
 * F12's retry policy (H:internal/requestconfig/requestconfig.go@8dd4897) and Go sets no timeout
 * (F23, settled 2026-11-10), so only a configured value warns.
 */
export class GoBehaviourWarningService {
  /**
   * @param parts - the v1 type, naming and surface services the name findings are found with.
   */
  constructor(private readonly parts: IGoBehaviourWarningParts) {}

  /**
   * Lists the warnings in model order: the client, then each written resource and its methods.
   *
   * @param model - the SDK model.
   * @returns the warnings, each once.
   */
  listWarnings(model: ISdkModel): ITargetWarning[] {
    return [
      ...this.listClientWarnings(model.client),
      ...listWrittenResources(model.resources).flatMap((resource) =>
        this.listResourceWarnings(resource),
      ),
    ];
  }

  /**
   * Lists the `Go/NameNotAllowed` findings of a v1 SDK: one per string enum it would write with a
   * value no pin names (`V1TypeService.findNameNote`), whose shape the shape finder refuses beside
   * it (Go plan correction 5). The enums are each written model's own and its properties', then
   * each written method's body fields'.
   *
   * @param model - the SDK model.
   * @returns the findings; none on v2, which refuses such a value as a shape alone.
   * @throws TargetConfigurationException (`Go/ConflictingSurfaceOptions`) when `code_style` and
   *   `enable_v2` name different surfaces.
   */
  listNameNotes(model: ISdkModel): ITargetWarning[] {
    const surface = this.parts.surfaceSelectionService.selectSurface(model.goTarget);
    if (surface !== GoSurface.v1) {
      return [];
    }
    const context: IGoTypeContext = { model, namingContext: { casing: model.casing, surface } };
    const bodyUses = listWrittenResources(model.resources).flatMap((resource) =>
      listWrittenMethods(resource.methods).flatMap((method) => {
        const owner = this.parts.goNamingService.toParamsTypeName(
          resource.name,
          method.name,
          context.namingContext,
        );
        return listBodyFields(method).flatMap(({ type, name, specPointer }) =>
          this.toEnumUses(
            type,
            this.parts.v1TypeService.toInlineTypeName(owner, name, context),
            specPointer,
          ),
        );
      }),
    );
    const modelUses = model.models
      .filter(({ excludedTargets }) => !excludedTargets.includes(goTarget))
      .flatMap((definition) => this.listModelEnumUses(definition, context));
    return [...modelUses, ...bodyUses].flatMap(({ type, enumName, specPointer }) => {
      const note = this.parts.v1TypeService.findNameNote(type, enumName, specPointer, context);
      return note === null ? [] : [note];
    });
  }

  /** A model's own enum, then its written properties' inline enums. */
  private listModelEnumUses(definition: IModelDefinition, context: IGoTypeContext): IGoV1EnumUse[] {
    const { name, nonObjectType, properties, specPointer, wireUse } = definition;
    return [
      ...this.toEnumUses(nonObjectType, name, specPointer),
      ...properties
        .filter((property) => this.isWrittenProperty(property, wireUse))
        .flatMap((property) =>
          this.toEnumUses(
            property.type,
            this.parts.v1TypeService.toInlineTypeName(name, property.wireName, context),
            property.specPointer,
          ),
        ),
    ];
  }

  /**
   * Whether a property is declared on a side of the wire its model is used on, so no finding is
   * raised for a property neither side writes, and none without its refused shape.
   */
  private isWrittenProperty(property: IPropertyModel, wireUse: ModelWireUse): boolean {
    return (
      (wireUse !== ModelWireUse.request && listResponseProperties([property]).length > 0) ||
      (wireUse !== ModelWireUse.response && listRequestProperties([property]).length > 0)
    );
  }

  /** An enum use, when the type is an enum. */
  private toEnumUses(
    type: TypeReference | null,
    enumName: string,
    specPointer: string | null,
  ): IGoV1EnumUse[] {
    return type?.kind === TypeReferenceKind.enum ? [{ type, enumName, specPointer }] : [];
  }

  /** The client's options, environments, headers and request policy. */
  private listClientWarnings(client: IClientModel): ITargetWarning[] {
    const descriptions = [
      ...client.options.flatMap((option) => this.describeOptionBehaviours(option, client)),
      ...client.environments
        .filter(({ baseUrl }) => baseUrl.includes('{'))
        .map(({ name }) => `environment ${name} server variable`),
      ...(client.idempotencyHeader === null ? [] : ['the idempotency header']),
      ...client.defaultHeaders.map(({ name }) => `default header ${name}`),
      ...(client.isStainlessHeadersOmitted ? ['omitted Stainless headers'] : []),
      ...(client.timeoutMs === timeoutDefaultMs ? [] : ['the configured timeout']),
      ...(this.isDefaultRetryPolicy(client) ? [] : ['the configured retry policy']),
    ];
    return descriptions.map((description) => this.toWarning(`client: ${description}`, null));
  }

  /** What an option does beyond holding a value: where it is sent, its default, its server variable. */
  private describeOptionBehaviours(option: IClientOptionModel, client: IClientModel): string[] {
    const subject = `option ${option.name}`;
    const scheme = client.securitySchemes.find(({ name }) => name === option.securitySchemeName);
    return [
      ...(scheme === undefined || scheme.kind === SecuritySchemeKind.bearer
        ? []
        : [`${subject} credential of the ${scheme.kind} scheme (task 458)`]),
      ...(option.transport === null ? [] : [`${subject} sent in the ${option.transport.location}`]),
      ...(option.defaultValue === null ? [] : [`${subject} default`]),
      ...(option.serverVariable === null ? [] : [`${subject} server variable`]),
    ];
  }

  /** Whether the client keeps F12's default retry policy. */
  private isDefaultRetryPolicy(client: IClientModel): boolean {
    const { retryPolicy } = client;
    return (
      retryPolicy.maxRetries === retryDefaults.maxRetries &&
      retryPolicy.initialDelayMs === retryDefaults.initialDelayMs &&
      retryPolicy.maxDelayMs === retryDefaults.maxDelayMs
    );
  }

  /** A resource's default headers and deprecation, and its methods' request defaults and deprecations. */
  private listResourceWarnings(resource: IResourceModel): ITargetWarning[] {
    return [
      ...resource.defaultHeaders.map(({ name }) =>
        this.toWarning(`resource ${resource.name}: default header ${name}`, null),
      ),
      ...(resource.deprecation === null
        ? []
        : [this.toWarning(`resource ${resource.name}: deprecation`, null)]),
      ...listWrittenMethods(resource.methods).flatMap((method) => {
        const subject = `method ${resource.name}.${method.name}`;
        return [
          ...(method.requestDefaults === null ? [] : [`${subject}: request defaults`]),
          ...(method.deprecation === null ? [] : [`${subject}: deprecation`]),
        ].map((description) => this.toWarning(description, method.specPointer));
      }),
    ];
  }

  /**
   * Builds one warning.
   *
   * @param description - the behaviour, naming its subject.
   * @param specPointer - its spec node, or `null`.
   * @returns the warning.
   */
  private toWarning(description: string, specPointer: string | null): ITargetWarning {
    return {
      code: behaviourNotWrittenCode,
      specPointer,
      description: `${description} is not written yet (${goShapeOwner})`,
    };
  }
}
