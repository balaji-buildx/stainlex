import {
  type IMethodModel,
  type IMethodPaginationModel,
  type IMethodStreamingModel,
  type ISdkModel,
  type IWebhookUnwrapMethodModel,
  isPositionalArgument,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  findWrittenStreaming,
  type IResourceLocation,
  listWrittenWebhookMethods,
  type ResourceLayoutService,
  type TypeScriptNamingService,
  typeByResponseKind,
} from '@stainlex/target-typescript';

/**
 * Writes the method entries of `api.md`: the call as the generated SDK writes it, linked to the file
 * that holds it (F34).
 *
 * @remarks
 * Every name is the one the TypeScript writer writes: the resource path and method names are cased by
 * its naming service and the return types follow its rules (`ResourceMethodService`), so a line never
 * names a member the SDK lacks. The format is that of `api.md` in `@anthropic-ai/sdk` 0.85.0 (pinned
 * in the parity cache); what it shows no example of is marked UNCONFIRMED below.
 */
export class ApiMdMethodLineService {
  /**
   * @param typeScriptNamingService - cases method, argument and page alias names.
   * @param resourceLayoutService - lists the methods the SDK writes.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly resourceLayoutService: ResourceLayoutService,
  ) {}

  /**
   * Lists a resource's entries: its documented HTTP methods in config order, then its webhook
   * methods.
   *
   * @param owner - the client path to the methods, for example `client.messages.batches`.
   * @param filePath - the file the methods are written in.
   * @param methods - the resource's, or the client's, methods.
   * @param model - the SDK model.
   * @returns the lines. A `document: false` method, or one TypeScript does not write, has none.
   */
  listMethodLines(
    owner: string,
    filePath: string,
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): string[] {
    return this.resourceLayoutService
      .listWrittenMethods(methods)
      .filter(({ isDocumented }) => isDocumented)
      .map((method) => this.buildMethodLine(owner, filePath, method, model));
  }

  /**
   * Lists a written resource's entries: its documented HTTP methods in config order, then its
   * webhook-unwrap methods.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the lines.
   */
  listLocationLines(location: IResourceLocation, model: ISdkModel): string[] {
    const owner = ['client', ...location.propertyPath].join('.');
    return [
      ...this.listMethodLines(owner, location.filePath, location.resource.methods, model),
      ...listWrittenWebhookMethods(location.resource).map((method) =>
        this.buildWebhookLine(owner, location, method, model),
      ),
    ];
  }

  /**
   * Writes the entry of a webhook-unwrap method. It has no endpoint, so no `title`.
   *
   * @param owner - the client path to the method.
   * @param location - the resource that holds it, which names the event union and the file.
   * @param method - the webhook-unwrap method.
   * @param model - the SDK model, whose casing names the method.
   * @returns the line. A verified method takes the headers and an optional secret, an unverified
   *   one only the body, as the writer declares them (UNCONFIRMED: Stainless's own webhook line).
   */
  private buildWebhookLine(
    owner: string,
    location: IResourceLocation,
    method: IWebhookUnwrapMethodModel,
    model: ISdkModel,
  ): string {
    const name = this.typeScriptNamingService.toCamelCase(method.name, model.casing);
    const eventTypeName = this.typeScriptNamingService.toWebhookEventTypeName(
      location.className,
      method,
      model.casing,
    );
    const args = method.key === null ? 'body' : 'body, { headers, secret? }';
    return `- <code>${owner}.${this.buildLink(location.filePath, name)}(${args}) -> ${eventTypeName}</code>`;
  }

  /**
   * Writes the entry of one HTTP method: `title="<verb> <path>"`, the call and what it resolves to.
   *
   * @param owner - the client path to the method, for example `client.messages.batches`.
   * @param filePath - the file the method is written in.
   * @param method - the method.
   * @param model - the SDK model, whose casing names the method and its arguments.
   * @returns the line: positional arguments, then `{ ...params }` when the method has a params
   *   type, never `options?`. Its ` -> <type>` is left off only when the SDK model names no type for
   *   a response the type system says must have one (see `resolveReturnType`).
   */
  private buildMethodLine(
    owner: string,
    filePath: string,
    method: IMethodModel,
    model: ISdkModel,
  ): string {
    const { casing } = model;
    const name = this.typeScriptNamingService.toCamelCase(method.name, casing);
    const positional = method.parameters
      .filter(isPositionalArgument)
      .map((parameter) => this.typeScriptNamingService.toCamelCase(parameter.name, casing));
    const args = [...positional, ...(method.paramsTypeName === null ? [] : ['{ ...params }'])];
    const returnType = this.resolveReturnType(method, model);
    const arrow = returnType === null ? '' : ` -> ${returnType}`;
    return `- <code title="${method.httpMethod} ${method.path}">${owner}.${this.buildLink(filePath, name)}(${args.join(', ')})${arrow}</code>`;
  }

  /**
   * Writes the anchor that links a member to the file that holds it.
   *
   * @param filePath - the file, relative to the SDK's root.
   * @param text - the member's name.
   * @returns the anchor.
   */
  private buildLink(filePath: string, text: string): string {
    return `<a href="./${filePath}">${text}</a>`;
  }

  /**
   * Names what a method resolves to, as the writer types it: the event stream of a stream-only
   * method, a page, the unread `Response` or text of a non-JSON body, its response type, or `void`.
   *
   * @param method - the method.
   * @param model - the SDK model, whose casing names a page alias.
   * @returns the type name, or `null` when the SDK model names none (a response that is not a model
   *   always has an inferred name, so this marks a broken model, and the line shows no return).
   * @remarks
   * A dual-mode method (a `param_discriminator`) is shown by its non-streaming response, as AN shows
   * `client.messages.create` as `Message`: its `stream: true` overload is the params' business. Only
   * a method that always streams shows `Stream<Event>` (UNCONFIRMED: AN has none). A page of a
   * non-model item is shown by its class alone, because the item's TypeScript spelling is the
   * writer's alone to render.
   */
  private resolveReturnType(method: IMethodModel, model: ISdkModel): string | null {
    const streaming = findWrittenStreaming(method);
    if (streaming !== null && streaming.paramDiscriminator === null) {
      return this.resolveStreamType(streaming);
    }
    if (method.pagination !== null) {
      return this.resolvePageType(method.pagination, model);
    }
    const bodyType = typeByResponseKind.get(method.responseKind);
    if (bodyType !== undefined) {
      return bodyType;
    }
    if (method.responseType === null) {
      return 'void';
    }
    return method.responseType.kind === TypeReferenceKind.model
      ? method.responseType.name
      : method.responseTypeName;
  }

  /**
   * Names the stream a stream-only method returns.
   *
   * @param streaming - the method's written streaming model.
   * @returns `Stream<Event>`, or `Stream` alone when the SDK model names no event type.
   */
  private resolveStreamType(streaming: IMethodStreamingModel): string {
    const eventName =
      streaming.eventTypeName ??
      (streaming.eventType.kind === TypeReferenceKind.model ? streaming.eventType.name : null);
    return eventName === null ? 'Stream' : `Stream<${eventName}>`;
  }

  /**
   * Names the page a paginated method returns: the alias of its item's page when it has one
   * (`ModelInfosPage`), else the page class.
   *
   * @param pagination - the method's pagination.
   * @param model - the SDK model, whose casing names the alias and the class.
   * @returns the page's name.
   */
  private resolvePageType(pagination: IMethodPaginationModel, model: ISdkModel): string {
    return pagination.hasPageAlias && pagination.itemType.kind === TypeReferenceKind.model
      ? this.typeScriptNamingService.toPageAliasName(pagination.itemType.name, model.casing)
      : this.typeScriptNamingService.toPascalCase(pagination.schemeName, model.casing);
  }
}
