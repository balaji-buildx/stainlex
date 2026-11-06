import type { IMethodConfig } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiDiscriminator, IOpenApiOperation, IOpenApiPathItem } from '@stainlex/openapi';

import { HttpMethod } from '../enums/http-method.enum.js';
import { SchemaDirection } from '../enums/schema-direction.enum.js';
import { WebhookKeyEncoding } from '../enums/webhook-key-encoding.enum.js';
import type { ILocatedSchemaNode } from '../interfaces/i-located-schema-node.js';
import type { IMethodDeclaration } from '../interfaces/i-method-declaration.js';
import type { IResourceScope } from '../interfaces/i-resource-scope.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { IWebhookKeyModel } from '../interfaces/i-webhook-key-model.js';
import type { IWebhookUnwrapMethodModel } from '../interfaces/i-webhook-unwrap-method-model.js';
import type { IWebhookUnwrapMethodParts } from '../interfaces/i-webhook-unwrap-method-parts.js';

/** The `webhooks` section of a 3.1 spec, which holds the webhook operations. */
const webhooksKey = 'webhooks';

/** The prefix of an `event_types` value written as a pointer into `webhooks` (UNCONFIRMED, D38). */
const webhookPointerPrefix = '#/webhooks/';

/**
 * The honoured method keys a webhook-unwrap method can never apply (D49), because it binds no
 * endpoint: they belong to an `http` or `alias` method.
 */
const notApplicableKeys: ReadonlyArray<keyof IMethodConfig> = [
  'endpoint',
  'to',
  'positional_params',
  'unwrap_response',
  'body_param_name',
  'paginated',
];

/**
 * Maps one `type: webhook_unwrap` method onto the spec's 3.1 `webhooks` operations (F17).
 *
 * @remarks
 * - The events are the operations `event_types` names, in its order; empty or absent, every
 *   operation of `webhooks`, in spec order. An `event_types` value names a `webhooks` entry, bare or
 *   as `#/webhooks/<name>` (UNCONFIRMED, D38: no source shows the value's form). Every operation of
 *   that entry is an event.
 * - The event type is one union of each operation's JSON request body schema, typed as a response is
 *   (the SDK receives it), discriminated by `discriminator`: a property name, or an OpenAPI
 *   discriminator object, whose `mapping` is read as a `oneOf`'s.
 * - Checks, each an Error that leaves the method out: no `webhooks` (`Webhook/OASWebhooksMissing`),
 *   an `event_types` value naming no operation (`Webhook/OperationNotFound`), an operation whose
 *   request body is missing or not JSON (`Webhook/UnsupportedContentType`; a missing body is
 *   UNCONFIRMED, D38).
 * - `webhook_key_opt` as a name is that option with `base64`; the object form gives its `encoding`;
 *   `null` or absent is the unverified form. One naming no `client_settings.opts` entry is
 *   `ClientOpt/NotFound` (Warning) and the unverified form.
 * - `description` and `summary` are read (MB-13). Its honoured `http` keys are
 *   `Config/KeyNotApplicable`, and `document` is `Config/NotYetHonoured`: no webhook snippet is
 *   documented yet.
 */
export class WebhookUnwrapMethodService {
  /**
   * @param parts - the key-path, pointer, endpoint-shape, type-reference and method-config services.
   */
  constructor(private readonly parts: IWebhookUnwrapMethodParts) {}

  /**
   * Maps one webhook-unwrap method.
   *
   * @param scope - the resource that declares it.
   * @param method - the method's declaration.
   * @param context - the build context.
   * @returns the method, or `null` when an Error leaves it out.
   */
  mapMethod(
    scope: IResourceScope,
    method: IMethodDeclaration,
    context: ISdkModelBuildContext,
  ): IWebhookUnwrapMethodModel | null {
    const { declaration, location } = method;
    const methodTokens = [...scope.keyTokens, 'methods', method.name];
    this.reportIgnoredKeys(methodTokens, declaration, context);
    const entries = this.listEvents(methodTokens, declaration, location, context);
    if (entries === null) {
      return null;
    }
    const discriminator = this.toDiscriminator(declaration.discriminator);
    const attributes = this.parts.methodConfigReadService.readAttributes(
      scope,
      declaration,
      location,
      context,
    );
    return {
      name: method.name,
      event: this.parts.typeReferenceService.buildLocatedUnion(entries, discriminator, {
        ...context,
        direction: SchemaDirection.response,
      }),
      discriminator: discriminator?.propertyName ?? null,
      key: this.resolveKey(methodTokens, declaration.webhook_key_opt, context),
      description: declaration.description ?? null,
      summary: declaration.summary ?? null,
      deprecation: attributes.deprecation,
      excludedTargets: attributes.excludedTargets,
      configPointer: this.parts.keyPathService.format(methodTokens),
    };
  }

  /**
   * Lists the request body schema of each event, reporting what cannot be one.
   *
   * @returns the schemas in event order, or `null` after at least one Error.
   */
  private listEvents(
    methodTokens: readonly string[],
    declaration: IMethodConfig,
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): ILocatedSchemaNode[] | null {
    const webhooks = context.spec.document.webhooks ?? {};
    const webhookNames = Object.keys(webhooks);
    if (webhookNames.length === 0) {
      context.collector.add({
        code: 'Webhook/OASWebhooksMissing',
        severity: DiagnosticSeverity.error,
        location,
        target: null,
        message: `${this.toKeyPath(methodTokens)} is a webhook_unwrap method, but the spec has no webhooks section, so it is not generated.`,
        fix: 'Declare the events under the OpenAPI 3.1 top-level webhooks.',
      });
      return null;
    }
    const names = this.resolveWebhookNames(methodTokens, declaration, webhookNames, context);
    const entries = names?.flatMap((name) => this.listBodies(name, webhooks[name], context));
    const hasError = names === null || entries === undefined || entries.includes(null);
    return hasError ? null : entries.flatMap((entry) => entry ?? []);
  }

  /**
   * Resolves the `webhooks` entries a method's events come from: those `event_types` names, else
   * every entry.
   *
   * @returns the entry names, or `null` when one is not in the spec, after its finding.
   */
  private resolveWebhookNames(
    methodTokens: readonly string[],
    declaration: IMethodConfig,
    webhookNames: readonly string[],
    context: ISdkModelBuildContext,
  ): string[] | null {
    const eventTypes = Object.entries(declaration.event_types ?? {});
    if (eventTypes.length === 0) {
      return [...webhookNames];
    }
    const names = eventTypes.map(([eventName, operation]) => {
      const written = String(operation);
      const name = written.startsWith(webhookPointerPrefix)
        ? written.slice(webhookPointerPrefix.length)
        : written;
      if (webhookNames.includes(name)) {
        return name;
      }
      const eventTokens = [...methodTokens, 'event_types', eventName];
      context.collector.add({
        code: 'Webhook/OperationNotFound',
        severity: DiagnosticSeverity.error,
        location: this.locateKey(eventTokens, context),
        target: null,
        message: `${this.toKeyPath(eventTokens)} names the webhook ${name}, which the spec's webhooks section does not have.`,
        fix: `Name an entry of webhooks: ${webhookNames.join(', ')}.`,
      });
      return null;
    });
    return names.includes(null) ? null : names.flatMap((name) => name ?? []);
  }

  /**
   * Lists the JSON request body of each operation of one `webhooks` entry, in HTTP-method order.
   *
   * @returns one schema per operation, or `null` in place of an operation whose body is missing or
   *   not JSON, after its finding.
   */
  private listBodies(
    name: string,
    pathItem: IOpenApiPathItem | undefined,
    context: ISdkModelBuildContext,
  ): Array<ILocatedSchemaNode | null> {
    return Object.values(HttpMethod).flatMap((httpMethod) => {
      const operation = pathItem?.[httpMethod];
      return pathItem === undefined || operation === undefined
        ? []
        : [this.resolveEventBody(pathItem, operation, [webhooksKey, name, httpMethod], context)];
    });
  }

  /**
   * Resolves one webhook operation's JSON request body schema.
   *
   * @param operationSegments - the operation's pointer segments, `['webhooks', name, verb]`.
   * @returns the schema, located; or `null` when the body is missing or not JSON, after its finding.
   */
  private resolveEventBody(
    pathItem: IOpenApiPathItem,
    operation: IOpenApiOperation,
    operationSegments: readonly string[],
    context: ISdkModelBuildContext,
  ): ILocatedSchemaNode | null {
    const { requestBody } = this.parts.endpointShapeService.resolveParts(
      pathItem,
      operation,
      operationSegments,
      context,
    );
    if (requestBody?.isJson === true) {
      return { node: requestBody.jsonSchema ?? true, location: requestBody.schemaLocation };
    }
    const bodyPointer = this.parts.specPointerService.format([...operationSegments, 'requestBody']);
    context.collector.add({
      code: 'Webhook/UnsupportedContentType',
      severity: DiagnosticSeverity.error,
      location: this.parts.specPointerService.locateNode(context.spec.positions, bodyPointer),
      target: null,
      message: `The webhook ${operationSegments[1] ?? ''} has ${requestBody?.mediaType ?? 'no'} request body, not application/json, so the method that unwraps it is not generated.`,
      fix: 'Give the webhook an application/json request body.',
    });
    return null;
  }

  /**
   * Resolves the signing key from `webhook_key_opt`, reporting an option the client does not have.
   *
   * @returns the key, or `null` for the unverified form.
   */
  private resolveKey(
    methodTokens: readonly string[],
    keyOption: IMethodConfig['webhook_key_opt'],
    context: ISdkModelBuildContext,
  ): IWebhookKeyModel | null {
    if (keyOption === undefined || keyOption === null) {
      return null;
    }
    const key = this.toKeyModel(keyOption);
    if (Object.hasOwn(context.config.client_settings?.opts ?? {}, key.optionName)) {
      return key;
    }
    const keyTokens = [...methodTokens, 'webhook_key_opt'];
    context.collector.add({
      code: 'ClientOpt/NotFound',
      severity: DiagnosticSeverity.warning,
      location: this.locateKey(keyTokens, context),
      target: null,
      message: `${this.toKeyPath(keyTokens)} names the client option ${key.optionName}, which client_settings.opts does not declare, so the method does not verify.`,
      fix: `Declare ${key.optionName} under client_settings.opts, or name an option it declares.`,
    });
    return null;
  }

  /** Reads a set `webhook_key_opt`: a name is that option with `base64`, the object form as given. */
  private toKeyModel(keyOption: NonNullable<IMethodConfig['webhook_key_opt']>): IWebhookKeyModel {
    if (typeof keyOption === 'string') {
      return { optionName: keyOption, encoding: WebhookKeyEncoding.base64 };
    }
    const isUtf8 = keyOption.encoding === WebhookKeyEncoding.utf8.valueOf();
    return {
      optionName: keyOption.name,
      encoding: isUtf8 ? WebhookKeyEncoding.utf8 : WebhookKeyEncoding.base64,
    };
  }

  /** Reads `discriminator` as an OpenAPI discriminator object, or `undefined` when it is unset. */
  private toDiscriminator(
    discriminator: IMethodConfig['discriminator'],
  ): IOpenApiDiscriminator | undefined {
    if (discriminator === undefined) {
      return undefined;
    }
    if (typeof discriminator === 'string') {
      return { propertyName: discriminator };
    }
    const { propertyName, mapping } = discriminator;
    return {
      ...(propertyName === undefined ? {} : { propertyName }),
      ...(mapping === undefined ? {} : { mapping: { ...mapping } }),
    };
  }

  /** Reports the honoured keys a webhook-unwrap method does not apply. */
  private reportIgnoredKeys(
    methodTokens: readonly string[],
    declaration: IMethodConfig,
    context: ISdkModelBuildContext,
  ): void {
    const { methodConfigReadService } = this.parts;
    for (const key of notApplicableKeys) {
      methodConfigReadService.reportIgnoredKey(
        [...methodTokens, key],
        declaration[key] === undefined ? null : 'Config/KeyNotApplicable',
        'a webhook_unwrap method binds no endpoint, so it does not apply',
        context,
      );
    }
    methodConfigReadService.reportIgnoredKey(
      [...methodTokens, 'document'],
      declaration.document === undefined ? null : 'Config/NotYetHonoured',
      'a webhook_unwrap method has no documented snippet yet (F17)',
      context,
    );
  }

  /** Writes a config key's path. */
  private toKeyPath(tokens: readonly string[]): string {
    return this.parts.keyPathService.format(tokens);
  }

  /** Locates a config key. */
  private locateKey(
    tokens: readonly string[],
    context: ISdkModelBuildContext,
  ): IDiagnosticLocation {
    return this.parts.keyPathService.locateConfigKey(context.configDocument, tokens);
  }
}
