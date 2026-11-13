import {
  type IClientModel,
  type IClientOptionModel,
  type IMethodModel,
  type IParameterModel,
  type ISdkModel,
  PrimitiveKind,
  SecuritySchemeKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { findPathTransportOption } from '../constants/path-transport.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import { findWrittenWebSocketMethod } from '../constants/web-socket-method.constant.js';
import type { IOperationSecurity } from '../interfaces/i-operation-security.js';
import type { ClientMemberShapeService } from './client-member-shape.service.js';
import type { SecuritySchemeShapeService } from './security-scheme-shape.service.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The TypeScript type each scalar is written as, which says what can be assigned to what. */
const writtenTypeByPrimitive: Readonly<Record<PrimitiveKind, string>> = {
  [PrimitiveKind.string]: 'string',
  [PrimitiveKind.integer]: 'number',
  [PrimitiveKind.number]: 'number',
  [PrimitiveKind.boolean]: 'boolean',
  [PrimitiveKind.unknown]: 'unknown',
  [PrimitiveKind.file]: 'Uploadable',
};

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
   * @param clientMemberShapeService - lists the names that would declare one client member twice.
   * @param securitySchemeShapeService - lists what about the security schemes cannot be written.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly clientMemberShapeService: ClientMemberShapeService,
    private readonly securitySchemeShapeService: SecuritySchemeShapeService,
  ) {}

  /**
   * Lists what about the client the writer cannot write: a non-string option that reads an
   * environment variable and a protocol-relative environment (F10, rulings OD-14 and OD-21); an
   * option a path parameter reads that cannot be assigned to it; what about the security schemes
   * cannot be written (`SecuritySchemeShapeService`, F11); written operations whose security no
   * option can satisfy, which would send no credential at all (F11); and every name that would
   * declare one client member twice (`ClientMemberShapeService`).
   *
   * @param model - the SDK model.
   * @returns the shapes, in that order.
   */
  listClientShapes(model: ISdkModel): IUnwritableShape[] {
    const { client } = model;
    const operations = this.listSecurityOperations(model);
    return [
      ...this.listEnvironmentOptionShapes(client),
      ...this.listProtocolRelativeEnvironmentShapes(client),
      ...this.listPathTransportShapes(model),
      ...this.securitySchemeShapeService.listSecuritySchemeShapes(client, [
        ...operations.flatMap(({ alternatives }) => alternatives),
        ...this.listWebSocketSecurityAlternatives(model),
      ]),
      ...this.listUnsatisfiedSecurityShapes(client, operations),
      ...this.clientMemberShapeService.listMemberShapes(model),
    ];
  }

  /**
   * Lists every written method's security, the resources' methods first, then the client's, so
   * `listUnsatisfiedSecurityShapes` and the shared-header check read one list.
   *
   * @param model - the SDK model.
   * @returns one entry per written method, with its effective security alternatives.
   */
  private listSecurityOperations(model: ISdkModel): IOperationSecurity[] {
    return [
      ...this.resourceLayoutService
        .listWrittenResources(model)
        .flatMap(({ names, resource }) =>
          this.toSecurityOperations(names.join('.'), resource.methods),
        ),
      ...this.toSecurityOperations('client', model.client.methods),
    ];
  }

  /**
   * Lists the security alternatives of every written websocket handshake, each as the scheme names
   * it requires together: the root list, which `SecurityRequirementService` writes as the
   * handshake's `__security`.
   */
  private listWebSocketSecurityAlternatives(model: ISdkModel): Array<readonly string[]> {
    return this.resourceLayoutService.listWrittenResources(model).flatMap(({ resource }) => {
      const webSocketMethod = findWrittenWebSocketMethod(resource);
      return (webSocketMethod?.securityAlternatives ?? []).map((alternative) =>
        alternative.map(({ schemeName }) => schemeName),
      );
    });
  }

  /**
   * Lists each `number`, `integer` or `boolean` option with a `read_env`: its binding would assign
   * the environment string to a non-string field, which does not compile, and how Stainless converts
   * the string is not sourced (ruling OD-14, UNCONFIRMED).
   */
  private listEnvironmentOptionShapes(client: IClientModel): IUnwritableShape[] {
    return client.options.flatMap(({ name, type, environmentVariable }) =>
      environmentVariable === null || type === PrimitiveKind.string
        ? []
        : [
            toUnwritableShape(
              UnwritableShapeKind.nonStringEnvironmentOption,
              null,
              `option ${name}: a ${type} option cannot read ${environmentVariable}, because converting an environment string is not sourced (UNCONFIRMED)`,
              `client_settings.opts.${name}.read_env`,
            ),
          ],
    );
  }

  /**
   * Lists each environment whose URL starts `//`. `buildURL` parses the base URL with no base of its
   * own, which throws for a protocol-relative URL in every runtime, so every request to that
   * environment would fail. The SDK model keeps the environment with the catalogue's Note; the URL is
   * never rewritten to a scheme, because no source says which one Stainless uses (ruling OD-21,
   * UNCONFIRMED).
   *
   * @param client - the client model.
   * @returns one shape per such environment, at `environments.<name>`, in config order.
   */
  private listProtocolRelativeEnvironmentShapes(client: IClientModel): IUnwritableShape[] {
    return client.environments.flatMap(({ name, baseUrl }) =>
      baseUrl.startsWith('//')
        ? [
            toUnwritableShape(
              UnwritableShapeKind.protocolRelativeEnvironment,
              null,
              `environment ${name}: ${baseUrl} is protocol-relative, and a request URL cannot be built from it without a base (UNCONFIRMED)`,
              `environments.${name}`,
            ),
          ]
        : [],
    );
  }

  /**
   * Lists each option that fills a path parameter (`send_as_path_param`) of a written method whose
   * type the option's own cannot be assigned to: `string` to `string`, `number` or `integer` to a
   * number, `boolean` to `boolean`, anything to an untyped parameter, and nothing to an enum, a
   * constant or any other type. The fallback `x ??= this._client.option` would not compile, and no
   * source says how Stainless converts the value (F10, UNCONFIRMED).
   *
   * @param model - the SDK model.
   * @returns one shape per such option, at its `send_as_path_param`, naming the first mismatch.
   */
  private listPathTransportShapes(model: ISdkModel): IUnwritableShape[] {
    const methods = [
      ...this.resourceLayoutService
        .listWrittenResources(model)
        .flatMap(({ resource }) => this.resourceLayoutService.listWrittenMethods(resource.methods)),
      ...this.resourceLayoutService.listWrittenMethods(model.client.methods),
    ];
    const mismatches = new Map<IClientOptionModel, IParameterModel>();
    for (const parameter of methods.flatMap(({ parameters }) => parameters)) {
      const option = findPathTransportOption(parameter, model.client);
      if (
        option !== undefined &&
        !mismatches.has(option) &&
        !this.isAssignable(option, parameter)
      ) {
        mismatches.set(option, parameter);
      }
    }
    return [...mismatches].map(([option, parameter]) => {
      const article = option.type === PrimitiveKind.integer ? 'an' : 'a';
      const parameterType =
        parameter.type.kind === TypeReferenceKind.primitive
          ? writtenTypeByPrimitive[parameter.type.primitive]
          : parameter.type.kind;
      return toUnwritableShape(
        UnwritableShapeKind.pathTransportTypeMismatch,
        parameter.specPointer,
        `option ${option.name}: ${article} ${option.type} option cannot fill the path parameter ${parameter.wireName}, whose type is ${parameterType}, because converting it is not sourced (UNCONFIRMED)`,
        `client_settings.opts.${option.name}.send_as_path_param`,
      );
    });
  }

  /** Whether an option's value can be assigned to a path parameter as TypeScript writes both. */
  private isAssignable(option: IClientOptionModel, parameter: IParameterModel): boolean {
    if (parameter.type.kind !== TypeReferenceKind.primitive) {
      return false;
    }
    const parameterType = writtenTypeByPrimitive[parameter.type.primitive];
    return parameterType === 'unknown' || parameterType === writtenTypeByPrimitive[option.type];
  }

  /**
   * Lists, as one shape, the written operations that require authentication when no client option
   * supplies every scheme of any one of their alternatives, so the client would send no credential
   * they accept (F11).
   *
   * @remarks
   * An operation's alternatives are its own `security`, else the document's. It needs no option when
   * none apply or `{}` is one of them. An option counts as supplying a scheme when it names it,
   * nullable or not, and whatever the scheme's kind except digest: digest is not written for
   * TypeScript (the scheme is skipped with `Security/DigestAuthNotSupported`), so an option bound to
   * it sends nothing and does not count, and an operation only digest authenticates is refused
   * (M10, ruling 2026-11-05). Stainless may build such a config as a credential-less SDK
   * (UNCONFIRMED, D38).
   * Reading the lists fully (option selection per operation) stays F11 (phase 2).
   *
   * @param client - the client model.
   * @param securityOperations - every written method's security, as `listSecurityOperations` lists it.
   */
  private listUnsatisfiedSecurityShapes(
    client: IClientModel,
    securityOperations: readonly IOperationSecurity[],
  ): IUnwritableShape[] {
    const digestNames = new Set(
      client.securitySchemes
        .filter(({ kind }) => kind === SecuritySchemeKind.digest)
        .map(({ name }) => name),
    );
    const suppliedSchemes = new Set(
      client.options.flatMap((option) => option.securitySchemeName ?? []),
    );
    for (const name of digestNames) {
      suppliedSchemes.delete(name);
    }
    const operations = securityOperations.filter(({ alternatives }) => {
      const isRequired = alternatives.length > 0 && alternatives.every((names) => names.length > 0);
      return (
        isRequired &&
        !alternatives.some((names) => names.every((name) => suppliedSchemes.has(name)))
      );
    });
    const [first] = operations;
    if (first === undefined) {
      return [];
    }
    const missing = [
      ...new Set(
        operations.flatMap(({ alternatives }) =>
          alternatives.flat().filter((name) => !suppliedSchemes.has(name)),
        ),
      ),
    ];
    const examples = operations
      .slice(0, 3)
      .map(
        ({ subject, alternatives }) =>
          `${subject} (one of: ${alternatives.map((names) => names.join(' + ')).join(' | ')})`,
      );
    return [
      toUnwritableShape(
        UnwritableShapeKind.missingCredentialOption,
        first.specPointer,
        `client ${client.className}: ${String(operations.length)} operation(s) require credentials that no client option supplies, for example ${examples.join('; ')}.${this.describeMissingSchemes(missing, digestNames)}`,
        'client_settings.opts',
      ),
    ];
  }

  /**
   * Says what to do about the schemes no option supplies. A scheme with no option is bound with
   * `client_settings.opts`; a digest scheme cannot be, because digest is not written for TypeScript,
   * so its option never counts.
   *
   * @param missing - the schemes of the unsatisfied alternatives that no option supplies.
   * @param digestNames - the names of the document's digest schemes.
   * @returns the sentences that follow the examples, each starting with a space.
   */
  private describeMissingSchemes(
    missing: readonly string[],
    digestNames: ReadonlySet<string>,
  ): string {
    const unbound = missing.filter((name) => !digestNames.has(name));
    const digest = missing.filter((name) => digestNames.has(name));
    return [
      ...(unbound.length === 0
        ? []
        : [
            ` Schemes with no option: ${unbound.join(', ')}. Bind a client option to each scheme of one alternative with client_settings.opts.<name>.auth: { security_scheme: <scheme> }`,
          ]),
      ...(digest.length === 0
        ? []
        : [
            ` Digest authentication is not written for TypeScript, so a client option bound to ${digest.join(' or ')} does not supply it`,
          ]),
    ].join('.');
  }

  /** Maps written methods to what the security check reads, one entry each. */
  private toSecurityOperations(
    ownerPath: string,
    methods: readonly IMethodModel[],
  ): IOperationSecurity[] {
    return this.resourceLayoutService.listWrittenMethods(methods).map((method) => ({
      subject: `method ${ownerPath}.${method.name}`,
      specPointer: method.specPointer,
      alternatives: method.securityAlternatives.map((alternative) =>
        alternative.map(({ schemeName }) => schemeName),
      ),
    }));
  }
}
