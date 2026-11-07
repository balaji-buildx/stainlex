import {
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  type IWebhookUnwrapMethodModel,
  PrimitiveKind,
  WebhookKeyEncoding,
} from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  UnwritableShapeKind,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import {
  listWrittenWebhookMethods,
  webhookEventTypeKind,
} from '../constants/webhook-method.constant.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { MethodOwnedTypeService } from './method-owned-type.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The package a verified method delegates the Standard Webhooks check to (F17, M2-Q25). */
const standardWebhooksPackageName = 'standardwebhooks';

/** The library's verifier class, imported by name unless the file already has the name. */
const webhookClassName = 'Webhook';

/** The `@param` line of every webhook-unwrap method's body. */
const bodyParameterDoc = "@param body - the webhook's raw body, exactly as it was received.";

/**
 * Writes a resource's webhook-unwrap methods (F17) into its class, and lists what they cannot be
 * written with.
 *
 * @remarks
 * The surface follows lithic-node v0.143.0 (LI-M2b 1, OD-12), one written method per config method
 * (task 81):
 * - a verified method (`webhook_key_opt` set) takes `(body, { headers, secret })`. `secret`
 *   defaults to the key's client option. It builds a `standardwebhooks` `Webhook` from the key and
 *   runs `verify(body, headers)`, then parses the body. `headers` is required, in the type and at
 *   run time: called without it, the method throws before parsing and never skips verification
 *   (OD-34, a deliberate divergence from lithic's `parse`, F17 M2b amendment item 2). A `utf-8` key
 *   is used as raw bytes (`{ format: 'raw' }`); lithic shows no such key, so that rendering is
 *   UNCONFIRMED (LI-M2b 3);
 * - a missing key throws a plain `Error` naming the option and its environment variable (amendment
 *   item 3); a bad signature or timestamp throws the library's `WebhookVerificationError`, which
 *   is left to propagate (MB-12);
 * - an unverified method (`webhook_key_opt: null`) takes `(body)` alone and only parses (contract 8);
 * - the result is the method's event union, `<Resource><Method>Event`. The body is parsed, not
 *   validated, so an unknown discriminator value still comes back (F19).
 *
 * The library's `Webhook` is imported by name, as lithic does. When the name is taken in the file (a
 * written model named `Webhook`, or the resource class itself) the package is imported as the
 * namespace `standardwebhooks` instead, which no PascalCase type or class name can be (UNCONFIRMED,
 * D38: a stainlex choice).
 *
 * The missing-header error is the library's (`verify` reads the headers itself), not lithic's own
 * `Could not find <header> header` check, which the brief's `verify(body, headers)` leaves out
 * (UNCONFIRMED, D38). lithic's extra `unwrap` (untyped) and `verifySignature` members are not
 * written: they are not config methods, and a resource may have verified methods with different
 * keys (UNCONFIRMED, D38).
 */
export class WebhookMethodService {
  /**
   * @param typeScriptNamingService - cases method and option names.
   * @param sourceFileRendererService - writes doc comments and import statements.
   * @param methodOwnedTypeService - names the event unions and finds the clashing ones.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly sourceFileRendererService: SourceFileRendererService,
    private readonly methodOwnedTypeService: MethodOwnedTypeService,
  ) {}

  /**
   * Writes the class members of a resource's webhook-unwrap methods.
   *
   * @param location - a written resource.
   * @param model - the SDK model, for the key options and the casing.
   * @returns one method member per written webhook-unwrap method, in config order.
   */
  buildMethodMembers(location: IResourceLocation, model: ISdkModel): ITypeScriptMember[] {
    return listWrittenWebhookMethods(location.resource).map((method) => {
      const description = method.description ?? method.summary;
      const option = method.key === null ? null : this.requireKeyOption(method, model.client);
      const usage =
        option === null ? this.describeUnverified() : this.describeVerified(option, model);
      return {
        docComment: this.sourceFileRendererService.buildDocComment(
          [description, usage, bodyParameterDoc].filter((part) => part !== null).join('\n\n'),
          method.deprecation,
        ),
        code:
          option === null
            ? this.renderUnverified(method, location, model)
            : this.renderVerified(method, option, location, model),
      };
    });
  }

  /**
   * Imports `Webhook` from `standardwebhooks` into a resource file whose resource has a written
   * verified method; an unverified method needs nothing.
   *
   * @param location - a written resource.
   * @param model - the SDK model, whose written models may take the name `Webhook`.
   * @returns the import, or none.
   */
  buildImports(location: IResourceLocation, model: ISdkModel): ITypeScriptImport[] {
    const { sourceFileRendererService } = this;
    if (!listWrittenWebhookMethods(location.resource).some(({ key }) => key !== null)) {
      return [];
    }
    return [
      this.isWebhookClassNameTaken(location, model)
        ? sourceFileRendererService.buildNamespaceImport(
            standardWebhooksPackageName,
            standardWebhooksPackageName,
          )
        : sourceFileRendererService.buildNamedImport(standardWebhooksPackageName, [
            webhookClassName,
          ]),
    ];
  }

  /**
   * Whether the name `Webhook` is already taken in a resource's file: by the resource class
   * itself, or by a written model, which the file may declare or import.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns `true` when the library's class must be reached through a namespace import.
   */
  private isWebhookClassNameTaken(location: IResourceLocation, model: ISdkModel): boolean {
    return (
      location.className === webhookClassName ||
      model.models.some(
        ({ name, excludedTargets }) =>
          name === webhookClassName && !excludedTargets.includes(typescriptTarget),
      )
    );
  }

  /**
   * Lists what the written resources' webhook-unwrap methods cannot be written with:
   * - a key option that is not a string, which `standardwebhooks` cannot build a verifier from;
   * - an event type name another written type already has, which would declare or export one
   *   name twice.
   *
   * @param locations - every written resource.
   * @param model - the SDK model, as the writer writes it.
   * @returns the shapes, in resource and method order, each at its method's config key.
   */
  listWebhookShapes(locations: readonly IResourceLocation[], model: ISdkModel): IUnwritableShape[] {
    const clashingTypes = this.methodOwnedTypeService
      .listClashingTypes(locations, model)
      .filter(({ declaredKind }) => declaredKind === webhookEventTypeKind);
    const methods = locations.flatMap(({ names, resource }) =>
      listWrittenWebhookMethods(resource).map((method) => ({ names, method })),
    );
    return methods.flatMap(({ names, method }) => {
      const subject = `webhook method ${[...names, method.name].join('.')}`;
      const clashingNames = clashingTypes
        .filter(({ configKeyPath }) => configKeyPath === method.configKeyPath)
        .map(({ name }) => name);
      const option = model.client.options.find(({ name }) => name === method.key?.optionName);
      return [
        ...(option === undefined || option.type === PrimitiveKind.string
          ? []
          : [
              toUnwritableShape(
                UnwritableShapeKind.webhookKeyOptionType,
                null,
                `${subject}: its key option ${option.name} is not a string, which standardwebhooks needs`,
                method.configKeyPath,
              ),
            ]),
        ...clashingNames.map((eventName) =>
          toUnwritableShape(
            UnwritableShapeKind.webhookEventTypeNameClash,
            null,
            `${subject}: its event type name ${eventName} is a name another type already has`,
            method.configKeyPath,
          ),
        ),
      ];
    });
  }

  /**
   * Writes a verified method. It throws when `headers` is missing or `null` (OD-34), takes the key
   * from `secret` or else the client option, throws when there is none, verifies the signature
   * with `standardwebhooks`, and only then parses the body.
   *
   * @param method - the verified webhook-unwrap method.
   * @param option - the client option that holds its key.
   * @param location - its resource, which names the event type and may take the name `Webhook`.
   * @param model - the SDK model, for the casing, the client name and the written models.
   * @returns the method's code. A `utf-8` key is passed as its UTF-8 bytes with `format: 'raw'`,
   *   because the library reads a string raw key as UTF-16 code units cut to bytes (review I1).
   */
  private renderVerified(
    method: IWebhookUnwrapMethodModel,
    option: IClientOptionModel,
    location: IResourceLocation,
    model: ISdkModel,
  ): string {
    const optionName = this.typeScriptNamingService.toOptionName(option, model.casing);
    const eventTypeName = this.toEventTypeName(method, location, model);
    const webhookClass = this.isWebhookClassNameTaken(location, model)
      ? `${standardWebhooksPackageName}.${webhookClassName}`
      : webhookClassName;
    const webhook =
      method.key?.encoding === WebhookKeyEncoding.utf8
        ? `new ${webhookClass}(new TextEncoder().encode(secret), { format: 'raw' })`
        : `new ${webhookClass}(secret)`;
    return [
      `${this.typeScriptNamingService.toCamelCase(method.name, model.casing)}(`,
      'body: string,',
      'options: { headers: Record<string, string>; secret?: string | null },',
      `): ${eventTypeName} {`,
      'if (options?.headers == null) {',
      `throw new Error(${JSON.stringify(this.describeMissingHeaders(method, model))});`,
      '}',
      `const { headers, secret = this._client.${optionName} } = options;`,
      'if (secret === null) {',
      `throw new Error(${JSON.stringify(this.describeMissingKey(option, model, method))});`,
      '}',
      `${webhook}.verify(body, headers);`,
      `return JSON.parse(body) as ${eventTypeName};`,
      '}',
    ].join('\n');
  }

  /**
   * Writes an unverified method, which takes the body alone and only parses it (contract 8).
   *
   * @param method - the unverified webhook-unwrap method.
   * @param location - its resource, which names the event type.
   * @param model - the SDK model, for the casing.
   * @returns the method's code.
   */
  private renderUnverified(
    method: IWebhookUnwrapMethodModel,
    location: IResourceLocation,
    model: ISdkModel,
  ): string {
    const eventTypeName = this.toEventTypeName(method, location, model);
    return [
      `${this.typeScriptNamingService.toCamelCase(method.name, model.casing)}(body: string): ${eventTypeName} {`,
      `return JSON.parse(body) as ${eventTypeName};`,
      '}',
    ].join('\n');
  }

  /**
   * Names the event union a method returns, as `MethodOwnedTypeService` declares it.
   *
   * @param method - the webhook-unwrap method.
   * @param location - its resource, whose class name starts the type name.
   * @param model - the SDK model, for the casing.
   * @returns `<Resource><Method>Event`.
   */
  private toEventTypeName(
    method: IWebhookUnwrapMethodModel,
    location: IResourceLocation,
    model: ISdkModel,
  ): string {
    return this.typeScriptNamingService.toWebhookEventTypeName(
      location.className,
      method,
      model.casing,
    );
  }

  /**
   * Says, in a verified method's doc comment, how it checks the webhook.
   *
   * @param option - the client option that holds the key.
   * @param model - the SDK model, for the casing.
   * @returns the sentences.
   */
  private describeVerified(option: IClientOptionModel, model: ISdkModel): string {
    const optionName = this.typeScriptNamingService.toOptionName(option, model.casing);
    return [
      `Checks the webhook's Standard Webhooks signature with \`secret\`, else the client's \`${optionName}\` option, then parses the body into the event.`,
      'It never skips verification: called without `headers` it throws.',
    ].join(' ');
  }

  /**
   * Says, in an unverified method's doc comment, that it skips verification (contract 8).
   *
   * @returns the sentences.
   */
  private describeUnverified(): string {
    return "Parses the body into the event. It skips verification, so use it only where the webhook's origin is checked some other way.";
  }

  /**
   * Words the error a verified method throws when it is called without headers (OD-34).
   *
   * @param method - the verified method, whose name the message gives.
   * @param model - the SDK model, for the casing.
   * @returns the message.
   */
  private describeMissingHeaders(method: IWebhookUnwrapMethodModel, model: ISdkModel): string {
    const methodName = this.typeScriptNamingService.toCamelCase(method.name, model.casing);
    return `No webhook headers to verify with: pass the webhook's headers to ${methodName}, which never skips verification.`;
  }

  /**
   * Words the error a verified method throws when it has no key.
   *
   * @param option - the client option that holds the key, and its environment variable.
   * @param model - the SDK model, for the casing and the client name.
   * @param method - the verified method, whose name the message gives.
   * @returns the message.
   */
  private describeMissingKey(
    option: IClientOptionModel,
    model: ISdkModel,
    method: IWebhookUnwrapMethodModel,
  ): string {
    const optionName = this.typeScriptNamingService.toOptionName(option, model.casing);
    const methodName = this.typeScriptNamingService.toCamelCase(method.name, model.casing);
    const environment =
      option.environmentVariable === null
        ? ''
        : ` set the ${option.environmentVariable} environment variable,`;
    return `No webhook key to verify with: the ${optionName} client option is not set. Either${environment} pass ${optionName} to the ${model.client.className} client, or pass secret to ${methodName}.`;
  }

  /**
   * Finds the client option that holds a verified method's key.
   *
   * @throws UnwritableSdkModelException, as an internal guard: the SDK model gives a method a key
   *   only when the option exists (`ClientOpt/NotFound` otherwise).
   */
  private requireKeyOption(
    method: IWebhookUnwrapMethodModel,
    client: IClientModel,
  ): IClientOptionModel {
    const option = client.options.find(({ name }) => name === method.key?.optionName);
    if (option === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `webhook method ${method.name}`,
        `no client option is named ${method.key?.optionName ?? ''}`,
      );
    }
    return option;
  }
}
