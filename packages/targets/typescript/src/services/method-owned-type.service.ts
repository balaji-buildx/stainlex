import type { ISdkModel } from '@stainlex/sdk-model';

import {
  findWrittenWebSocketMethod,
  webSocketTypeKind,
} from '../constants/web-socket-method.constant.js';
import {
  listWrittenWebhookMethods,
  webhookEventTypeKind,
} from '../constants/webhook-method.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IMethodOwnedType } from '../interfaces/i-method-owned-type.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ResourceTypeDeclarationService } from './resource-type-declaration.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypePositionService } from './type-position.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Names and declares the types a resource file holds for its non-HTTP methods, each as a response
 * type is declared: a websocket method's event unions and handshake query (F14), and each
 * webhook-unwrap method's event union (F17).
 *
 * @remarks
 * - A websocket method's client events and query are in the request position, its server events in
 *   the response position. A webhook event is in the response position, since the SDK receives it.
 * - The names must not repeat a written model's, a written model's Param form (TS-2), a written
 *   method's inferred type name, or each other: `listClashingTypes` finds those, for the websocket
 *   and webhook writers to refuse.
 */
export class MethodOwnedTypeService {
  /**
   * @param resourceTypeDeclarationService - lists the HTTP-side type names a name must not repeat.
   * @param typeDeclarationService - declares each type.
   * @param typePositionService - builds each type's scope and lists the models a type uses.
   * @param typeScriptNamingService - names the types.
   */
  constructor(
    private readonly resourceTypeDeclarationService: ResourceTypeDeclarationService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly typePositionService: TypePositionService,
    private readonly typeScriptNamingService: TypeScriptNamingService,
  ) {}

  /**
   * Lists the types a resource's websocket method needs declared: its two event unions, then its
   * handshake query when it has one.
   *
   * @param location - a written resource.
   * @param model - the SDK model, whose casing names the types.
   * @returns the types in declaration order; none when the resource has no written websocket
   *   method.
   */
  listWebSocketTypes(location: IResourceLocation, model: ISdkModel): IMethodOwnedType[] {
    const method = findWrittenWebSocketMethod(location.resource);
    if (method === null) {
      return [];
    }
    const { clientEventTypeName, serverEventTypeName, queryTypeName } =
      this.typeScriptNamingService.toWebSocketNames(location.className, method, model.casing);
    const { configKeyPath } = method;
    const declaredKind = webSocketTypeKind;
    return [
      {
        name: clientEventTypeName,
        type: method.clientEvent,
        position: TypePosition.request,
        declaredKind,
        configKeyPath,
      },
      {
        name: serverEventTypeName,
        type: method.serverEvent,
        position: TypePosition.response,
        declaredKind,
        configKeyPath,
      },
      ...(method.query === null || queryTypeName === null
        ? []
        : [
            {
              name: queryTypeName,
              type: method.query,
              position: TypePosition.request,
              declaredKind,
              configKeyPath,
            },
          ]),
    ];
  }

  /**
   * Lists the event union of each webhook-unwrap method a resource writes (F17), named
   * `<Resource><Method>Event`.
   *
   * @param location - a written resource.
   * @param model - the SDK model, whose casing names the types.
   * @returns one response-position type per written method, in config order.
   */
  listWebhookEventTypes(location: IResourceLocation, model: ISdkModel): IMethodOwnedType[] {
    return listWrittenWebhookMethods(location.resource).map((method) => ({
      name: this.typeScriptNamingService.toWebhookEventTypeName(
        location.className,
        method,
        model.casing,
      ),
      type: method.event,
      position: TypePosition.response,
      declaredKind: webhookEventTypeKind,
      configKeyPath: method.configKeyPath,
    }));
  }

  /**
   * Lists every type a resource declares for its non-HTTP methods: its websocket types, then its
   * webhook event unions.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the types in declaration order.
   */
  listMethodOwnedTypes(location: IResourceLocation, model: ISdkModel): IMethodOwnedType[] {
    return [
      ...this.listWebSocketTypes(location, model),
      ...this.listWebhookEventTypes(location, model),
    ];
  }

  /**
   * Declares a resource's websocket and webhook types, each with its nested types, as a response
   * type is declared: an interface for a plain object, else a type alias.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the declarations; none when the resource has no written websocket or webhook method.
   */
  buildMethodOwnedTypeDeclarations(
    location: IResourceLocation,
    model: ISdkModel,
  ): ITypeScriptDeclaration[] {
    return this.listMethodOwnedTypes(location, model).flatMap(({ name, type, position }) => {
      const scope = this.typePositionService.buildScope(position, model.models);
      return [
        this.typeDeclarationService.buildResponseDeclaration(name, type, scope),
        ...this.typeDeclarationService.buildNestedNamespaces(
          name,
          this.typeDeclarationService.toResponseHolders(type, null),
          scope,
        ),
      ];
    });
  }

  /**
   * Lists the declared models a resource's websocket and webhook types use.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the model names, with repeats, in use order.
   */
  listMethodOwnedModelNames(location: IResourceLocation, model: ISdkModel): string[] {
    return this.listMethodOwnedTypes(location, model).flatMap(({ type, position }) =>
      this.typePositionService.listModelNames(
        type,
        this.typePositionService.buildScope(position, model.models),
      ),
    );
  }

  /**
   * Lists the written websocket and webhook types whose name another type already has: a written
   * model, a written method's inferred type, or another websocket or webhook type.
   *
   * @param locations - every written resource.
   * @param model - the SDK model, as the writer writes it.
   * @returns the clashing types, each with its method's config key, in resource order.
   */
  listClashingTypes(locations: readonly IResourceLocation[], model: ISdkModel): IMethodOwnedType[] {
    const ownedTypes = locations.flatMap((location) => this.listMethodOwnedTypes(location, model));
    const ownedNames = ownedTypes.map(({ name }) => name);
    const takenNames = new Set([
      ...this.resourceTypeDeclarationService.listWrittenTypeNames(locations, model),
      ...ownedNames.filter((name, index) => ownedNames.indexOf(name) !== index),
    ]);
    return ownedTypes.filter(({ name }) => takenNames.has(name));
  }
}
