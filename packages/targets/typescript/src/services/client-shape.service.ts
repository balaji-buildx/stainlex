import {
  type IClientModel,
  type IClientOptionModel,
  type IMethodModel,
  type IParameterModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  ParameterLocation,
  PrimitiveKind,
  SecuritySchemeKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { findPathTransportOption } from '../constants/path-transport.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { IOperationSecurity } from '../interfaces/i-operation-security.js';
import type { ClientMemberShapeService } from './client-member-shape.service.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The TypeScript type each scalar is written as, which says what can be assigned to what. */
const writtenTypeByPrimitive: Readonly<Record<PrimitiveKind, string>> = {
  [PrimitiveKind.string]: 'string',
  [PrimitiveKind.integer]: 'number',
  [PrimitiveKind.number]: 'number',
  [PrimitiveKind.boolean]: 'boolean',
  [PrimitiveKind.unknown]: 'unknown',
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
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly clientMemberShapeService: ClientMemberShapeService,
  ) {}

  /**
   * Lists what about the client the writer cannot write: a non-string option that reads an
   * environment variable and a protocol-relative environment (F10, rulings OD-14 and OD-21); more
   * than one security scheme under per-endpoint security, which sends only the
   * credentials each operation's own `security` lists; written operations whose security no option
   * can satisfy, which would send no credential at all (F11); a scheme that is not a bearer token,
   * basic credentials or an API key in a header (F11); two schemes that write one header; and every
   * name that would declare one client member twice (`ClientMemberShapeService`).
   *
   * @remarks
   * With one scheme, per-endpoint security would send its credential on every request, which differs
   * from the contract only for an operation that declares its own `security`. That is safe today
   * only because the edition switch `perEndpointSecurity` is not honoured and raises an Error
   * (`Config/NotYetHonoured`), so such a config never reaches the writer: when the switch is
   * honoured, this method must start listing it.
   *
   * @param model - the SDK model.
   * @returns the shapes, in that order.
   */
  listClientShapes(model: ISdkModel): IUnwritableShape[] {
    const { client } = model;
    const subject = `client ${client.className}`;
    return [
      ...this.listEnvironmentOptionShapes(client),
      ...this.listProtocolRelativeEnvironmentShapes(client),
      ...this.listPathTransportShapes(model),
      ...(client.isPerEndpointSecurity && client.securitySchemes.length > 1
        ? [
            toUnwritableShape(
              UnwritableShapeKind.multipleSecuritySchemes,
              null,
              `${subject}: ${client.securitySchemes.length} security schemes under per-endpoint security, which sends each operation only the credentials its own security lists`,
            ),
          ]
        : []),
      ...this.listHeaderCollisionShapes(client),
      ...client.securitySchemes.flatMap((scheme) => this.listSchemeShapes(scheme)),
      ...this.listUnsatisfiedSecurityShapes(model),
      ...this.clientMemberShapeService.listMemberShapes(model),
    ];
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
   * Reading the lists fully (option selection per operation) stays F11 (M2).
   */
  private listUnsatisfiedSecurityShapes(model: ISdkModel): IUnwritableShape[] {
    const { client } = model;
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
    const operations = [
      ...this.resourceLayoutService
        .listWrittenResources(model)
        .flatMap(({ names, resource }) =>
          this.toSecurityOperations(names.join('.'), resource.methods),
        ),
      ...this.toSecurityOperations('client', client.methods),
    ].filter(({ alternatives }) => {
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

  /**
   * Lists what about one security scheme the writer cannot send: OAuth2 credentials and an API key
   * outside a header (`unsupportedSecurityScheme`), and an `x-stainless-auth` key that applies to a
   * kind of scheme it does not (`misplacedAuthKey`), which would be dropped. An API key in the query
   * is documented, but no TypeScript output was found to follow, so it stays refused (UNCONFIRMED,
   * D38). A digest scheme is skipped, with `Security/DigestAuthNotSupported`, so it is not listed.
   */
  private listSchemeShapes(scheme: ISecuritySchemeModel): IUnwritableShape[] {
    if (scheme.kind === SecuritySchemeKind.digest) {
      return [];
    }
    const isHeaderKey =
      scheme.kind === SecuritySchemeKind.apiKey &&
      scheme.apiKeyLocation === ParameterLocation.header;
    const isWritten =
      scheme.kind === SecuritySchemeKind.bearer ||
      scheme.kind === SecuritySchemeKind.basic ||
      isHeaderKey;
    const credentials =
      scheme.kind === SecuritySchemeKind.apiKey
        ? `apiKey credentials in the ${scheme.apiKeyLocation}`
        : `${scheme.kind} credentials`;
    return [
      ...(isWritten
        ? []
        : [
            toUnwritableShape(
              UnwritableShapeKind.unsupportedSecurityScheme,
              scheme.specPointer,
              `security scheme ${scheme.name}: ${credentials}; only bearer, basic and header API-key credentials are written`,
            ),
          ]),
      ...this.listMisplacedAuthKeys(scheme),
    ];
  }

  /**
   * Names an `x-stainless-auth` key that applies to a kind of scheme it does not, which would be
   * dropped: `scheme_keyword` on an API key, or `disable_base64` beside anything but basic.
   *
   * @remarks
   * Refusing `disable_base64` beside a bearer token or an API key is UNCONFIRMED (D38): no cited
   * source says what Stainless does with it there. Refusing is the P1-safe reading, since writing
   * the SDK would drop the key silently.
   */
  private listMisplacedAuthKeys(scheme: ISecuritySchemeModel): IUnwritableShape[] {
    const isKeywordMisplaced =
      scheme.kind === SecuritySchemeKind.apiKey && scheme.authKeyword !== null;
    const isBase64Misplaced = scheme.kind !== SecuritySchemeKind.basic && scheme.isBase64Disabled;
    return isKeywordMisplaced || isBase64Misplaced
      ? [
          toUnwritableShape(
            UnwritableShapeKind.misplacedAuthKey,
            scheme.specPointer,
            `security scheme ${scheme.name}: x-stainless-auth applies to http schemes only (scheme_keyword) and to basic only (disable_base64)`,
          ),
        ]
      : [];
  }

  /**
   * Lists two schemes that write the same header, compared case-insensitively whatever the
   * edition: bearer and basic both write `Authorization`, and an API key may name any header. One
   * entry would replace the other, or the object literal would repeat a key, so a credential would
   * be lost silently (F11 contract 4: every supplied credential is sent).
   */
  private listHeaderCollisionShapes(client: IClientModel): IUnwritableShape[] {
    const headerNames = client.securitySchemes.flatMap((scheme) => {
      if (scheme.kind === SecuritySchemeKind.bearer || scheme.kind === SecuritySchemeKind.basic) {
        return ['authorization'];
      }
      if (
        scheme.kind === SecuritySchemeKind.apiKey &&
        scheme.apiKeyLocation === ParameterLocation.header &&
        scheme.apiKeyName !== null
      ) {
        return [scheme.apiKeyName.toLowerCase()];
      }
      return [];
    });
    const repeated = [
      ...new Set(headerNames.filter((name, index) => headerNames.indexOf(name) !== index)),
    ];
    return repeated.map((name) =>
      toUnwritableShape(
        UnwritableShapeKind.duplicateAuthHeader,
        null,
        `client ${client.className}: more than one security scheme writes the same header, ${name}`,
      ),
    );
  }
}
