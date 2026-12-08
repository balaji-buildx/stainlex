import {
  type IMethodModel,
  type IMethodPaginationModel,
  type IMethodStreamingModel,
  type ISdkModel,
  isPositionalArgument,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { IApiMdMethodOwner } from '@stainlex/writer-kit';

import {
  findWrittenStreaming,
  isUnconfiguredEventStream,
} from '../constants/streaming-method.constant.js';
import { typeByResponseKind } from './resource-method.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Writes the entry of one HTTP method in the TypeScript SDK's `api.md`: the call as the generated
 * client declares it, linked to the file that holds it (F34).
 *
 * @remarks
 * Every name is the one the TypeScript writer writes: the method and argument names come from its
 * naming service, and the return type from the same rules its method files use. The format is that
 * of `api.md` in `@anthropic-ai/sdk` 0.85.0 (pinned in the parity cache); what it shows no example
 * of is marked UNCONFIRMED below.
 */
export class TypeScriptApiMdLineService {
  /**
   * @param typeScriptNamingService - cases method, argument and page names as the writer does.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Writes the entry of one HTTP method: `title="<verb> <path>"`, the call and what it resolves to.
   *
   * @param method - the method.
   * @param owner - the client path to the method's owner and the file that holds the method.
   * @param model - the SDK model, whose casing names the method and its arguments.
   * @returns the line: positional arguments, then `{ ...params }` when the method has a params
   *   type, never `options?`. Its ` -> <type>` is left off only when the SDK model names no type for
   *   a response the type system says must have one (see `resolveReturnType`).
   */
  renderMethodLine(method: IMethodModel, owner: IApiMdMethodOwner, model: ISdkModel): string {
    const { casing } = model;
    const name = this.typeScriptNamingService.toCamelCase(method.name, casing);
    const positional = method.parameters
      .filter(isPositionalArgument)
      .map((parameter) => this.typeScriptNamingService.toParameterName(parameter.name, casing));
    const args = [...positional, ...(method.paramsTypeName === null ? [] : ['{ ...params }'])];
    const returnType = this.resolveReturnType(method, model);
    const arrow = returnType === null ? '' : ` -> ${returnType}`;
    return `- <code title="${method.httpMethod} ${method.path}">${owner.clientPath}.<a href="./${owner.filePath}">${name}</a>(${args.join(', ')})${arrow}</code>`;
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
   * `client.messages.create` as `Message`: its `stream: true` overload is the params' business. A
   * method that always streams shows `Stream<Event>` (UNCONFIRMED: AN has none), except the stream
   * of a `text/event-stream` response with no `streaming` block, which shows its event's type
   * alone, a plain `string` event as `string` though its declared alias is listed under the types:
   * hypeman-ts writes `logs(id, { ...params }) -> string` and `events(id, { ...params }) ->
   * BuildEvent`, and lists `InstanceLogsResponse` (`api.md:48,58,197@22f83f9d`; H5). A page of a
   * non-model item is shown by its class alone, because the item's TypeScript spelling is the
   * writer's alone to render.
   */
  private resolveReturnType(method: IMethodModel, model: ISdkModel): string | null {
    const streaming = findWrittenStreaming(method);
    if (streaming !== null && streaming.paramDiscriminator === null) {
      return this.resolveStreamType(method, streaming);
    }
    if (method.pagination !== null) {
      return this.resolvePageType(method.pagination, model);
    }
    const bodyType = typeByResponseKind.get(method.responseKind) ?? null;
    if (bodyType !== null) {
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
   * Names the event type an unconfigured `text/event-stream` method's line shows (H5).
   *
   * @param streaming - the method's written streaming model.
   * @returns the declared model's name, or the plain type's keyword (the SDK model types such an
   *   event only as a declared model or a plain `string`, `IMethodModel.unconfiguredEventStream`);
   *   `null` for any other type, which the SDK model does not give.
   */
  private resolveEventType({ eventType }: IMethodStreamingModel): string | null {
    if (eventType.kind === TypeReferenceKind.model) {
      return eventType.name;
    }
    if (eventType.kind === TypeReferenceKind.primitive) {
      return eventType.primitive;
    }
    return null;
  }

  /**
   * Names what a stream-only method's line shows.
   *
   * @param method - the method.
   * @param streaming - the method's written streaming model.
   * @returns its event type for an unconfigured event stream (`resolveEventType`); else
   *   `Stream<Event>`, or `Stream` alone when the SDK model names no event type.
   */
  private resolveStreamType(method: IMethodModel, streaming: IMethodStreamingModel): string | null {
    if (isUnconfiguredEventStream(method)) {
      return this.resolveEventType(streaming);
    }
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
    return pagination.hasPageAlias && pagination.itemName !== null
      ? this.typeScriptNamingService.toPageAliasName(
          pagination.itemName,
          pagination.schemeName,
          model.casing,
        )
      : this.typeScriptNamingService.toPascalCase(pagination.schemeName, model.casing);
  }
}
