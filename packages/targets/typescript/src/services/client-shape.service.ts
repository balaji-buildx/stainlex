import {
  type IClientModel,
  type ISdkModel,
  type ISecuritySchemeModel,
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
   * Lists what about the client M0 cannot write: no environment, so no default base URL (F10);
   * more than one security scheme, each of which would set `Authorization`; a scheme that is not a
   * bearer token read from an option, or one with an `x-stainless-auth` `scheme_keyword` (F11); and
   * a client method named, once cased, like an option, a resource property or another member,
   * which it would replace.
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
      ...(client.securitySchemes.length > 1
        ? [
            toUnwritableShape(
              UnwritableShapeKind.multipleSecuritySchemes,
              null,
              `${subject}: ${client.securitySchemes.length} security schemes would each set the Authorization header`,
            ),
          ]
        : []),
      ...client.securitySchemes.flatMap((scheme) => this.listSchemeShapes(client, scheme)),
      ...this.listMethodNameShapes(model),
    ];
  }

  /** Lists what about one security scheme M0 cannot send. */
  private listSchemeShapes(client: IClientModel, scheme: ISecuritySchemeModel): IUnwritableShape[] {
    const subject = `security scheme ${scheme.name}`;
    const hasOption = client.options.some(
      (candidate) => candidate.securitySchemeName === scheme.name,
    );
    return [
      ...(scheme.kind === SecuritySchemeKind.bearer && hasOption
        ? []
        : [
            toUnwritableShape(
              UnwritableShapeKind.securityScheme,
              scheme.specPointer,
              `${subject}: ${scheme.kind} credentials; M0 writes bearer tokens only`,
            ),
          ]),
      ...(scheme.authKeyword === null
        ? []
        : [
            toUnwritableShape(
              UnwritableShapeKind.authKeyword,
              scheme.specPointer,
              `${subject}: the x-stainless-auth scheme_keyword ${scheme.authKeyword}`,
            ),
          ]),
    ];
  }

  /** Lists each client method named, once cased, like another member of the client. */
  private listMethodNameShapes(model: ISdkModel): IUnwritableShape[] {
    const { client, casing } = model;
    const takenNames = [
      ...clientMemberNames,
      ...client.options.map((option) =>
        this.typeScriptNamingService.toCamelCase(option.name, casing),
      ),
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
