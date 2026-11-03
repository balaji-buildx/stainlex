import {
  type ISdkModel,
  type ISecuritySchemeModel,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { clientMemberNames } from '../constants/client-member-names.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Lists what about the client the TypeScript writer cannot write yet, for
 * `UnwritableShapeFinderService` (design §3C).
 *
 * @remarks
 * Kept beside `ClientClassService`, which writes the client, and reads the same model fields the
 * same way: option names cased as the class's members are, and the written resources and methods
 * from `ResourceLayoutService`.
 */
export class ClientShapeService {
  /**
   * @param typeScriptNamingService - cases option and method names as the client class does.
   * @param resourceLayoutService - lists the written resources and client methods.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly resourceLayoutService: ResourceLayoutService,
  ) {}

  /**
   * Lists what about the client the writer cannot write: no environment, so no default base URL
   * (F10); more than one security scheme under per-endpoint security, which sends only the
   * credentials each operation's own `security` lists; a scheme that is not a bearer token, basic
   * credentials or an API key in a header (F11); and a client method named, once cased, like an
   * option, a resource property or another member, which it would replace.
   *
   * @param model - the SDK model.
   * @returns the shapes, in that order.
   */
  listClientShapes(model: ISdkModel): IUnwritableShape[] {
    const { client } = model;
    const subject = `client ${client.className}`;
    return [
      ...(client.environments.length === 0
        ? [
            toUnwritableShape(
              UnwritableShapeKind.noEnvironment,
              null,
              `${subject}: no environments`,
              'environments',
            ),
          ]
        : []),
      ...(client.isPerEndpointSecurity && client.securitySchemes.length > 1
        ? [
            toUnwritableShape(
              UnwritableShapeKind.multipleSecuritySchemes,
              null,
              `${subject}: ${client.securitySchemes.length} security schemes under per-endpoint security, which sends each operation only the credentials its own security lists`,
            ),
          ]
        : []),
      ...client.securitySchemes.flatMap((scheme) => this.listSchemeShapes(scheme)),
      ...this.listMethodNameShapes(model),
    ];
  }

  /**
   * Lists what about one security scheme the writer cannot send: OAuth2 and digest credentials,
   * and an API key outside a header. An API key in the query is documented, but no TypeScript
   * output was found to follow, so it stays refused (UNCONFIRMED, D38).
   */
  private listSchemeShapes(scheme: ISecuritySchemeModel): IUnwritableShape[] {
    const isHeaderKey =
      scheme.kind === SecuritySchemeKind.apiKey &&
      scheme.apiKeyLocation === ParameterLocation.header;
    const isWritten =
      scheme.kind === SecuritySchemeKind.bearer ||
      scheme.kind === SecuritySchemeKind.basic ||
      isHeaderKey;
    if (isWritten) {
      return [];
    }
    const credentials =
      scheme.kind === SecuritySchemeKind.apiKey
        ? `apiKey credentials in the ${scheme.apiKeyLocation}`
        : `${scheme.kind} credentials`;
    return [
      toUnwritableShape(
        UnwritableShapeKind.securityScheme,
        scheme.specPointer,
        `security scheme ${scheme.name}: ${credentials}; only bearer, basic and header API-key credentials are written`,
      ),
    ];
  }

  /** Lists each client method named, once cased, like another member of the client. */
  private listMethodNameShapes(model: ISdkModel): IUnwritableShape[] {
    const { client, casing } = model;
    const takenNames = [
      ...clientMemberNames,
      ...client.options.map((option) => this.typeScriptNamingService.toOptionName(option, casing)),
      ...this.resourceLayoutService
        .listWrittenResources(model)
        .flatMap(({ propertyPath }) => (propertyPath.length === 1 ? propertyPath : [])),
    ];
    return this.resourceLayoutService.listWrittenMethods(client.methods).flatMap((method) => {
      const methodName = this.typeScriptNamingService.toCamelCase(method.name, casing);
      return takenNames.includes(methodName)
        ? [
            toUnwritableShape(
              UnwritableShapeKind.clientMemberCollision,
              method.specPointer,
              `method client.${method.name}: ${methodName} is already a member of the client class`,
            ),
          ]
        : [];
    });
  }
}
