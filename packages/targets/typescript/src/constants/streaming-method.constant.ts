import {
  type IMethodModel,
  type IMethodStreamingModel,
  type IParameterModel,
  type IStreamingHandlerModel,
  isParamsField,
  ResponseKind,
  StreamingAction,
  StreamingMatch,
  StreamFormat,
} from '@stainlex/sdk-model';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import { typescriptTarget } from './typescript-target.constant.js';

/**
 * Finds how the TypeScript SDK streams one method (F14).
 *
 * @param method - a method the SDK writes.
 * @returns its streaming model, or `null` when it does not stream or its `skip` leaves TypeScript
 *   out, in which case an event-stream or JSON Lines response is read as an unread binary
 *   `Response`, as one without a block is (MB-2; UNCONFIRMED for `skip`).
 */
export const findWrittenStreaming = ({ streaming }: IMethodModel): IMethodStreamingModel | null =>
  streaming === null || streaming.excludedTargets.includes(typescriptTarget) ? null : streaming;

/**
 * Whether a method's success response is read through `JSONLDecoder` (MB-1): a JSON Lines response
 * with no `streaming` block, written in the reference SDK's form with no handlers.
 *
 * @param streaming - the method's written streaming model.
 * @returns `true` for an unconfigured JSON Lines stream.
 */
export const isDecodedAsJsonLines = (streaming: IMethodStreamingModel): boolean =>
  !streaming.isConfigured && streaming.format === StreamFormat.jsonl;

/**
 * Whether some methods return a `Stream` (every written streaming method but an MB-1 one), or a
 * `JSONLDecoder` (an MB-1 one), so their file imports it.
 *
 * @param methods - the written methods of one file.
 * @param isDecoder - `true` to ask about `JSONLDecoder`, `false` about `Stream`.
 * @returns whether one of them does.
 */
export const isStreamReturned = (methods: readonly IMethodModel[], isDecoder: boolean): boolean =>
  methods.some((method) => {
    const streaming = findWrittenStreaming(method);
    return streaming !== null && isDecodedAsJsonLines(streaming) === isDecoder;
  });

/**
 * Finds the params field a dual-mode method's `param_discriminator` names, by its wire name (F14).
 *
 * @param method - the method.
 * @param discriminator - the `param_discriminator`, for example `stream`.
 * @returns the field, whose SDK name keys it in the params types; `undefined` when no params field
 *   has that wire name, which `MethodShapeService` refuses.
 */
export const findDiscriminatorField = (
  method: IMethodModel,
  discriminator: string,
): IParameterModel | undefined =>
  method.parameters.find(
    (parameter) => isParamsField(parameter) && parameter.wireName === discriminator,
  );

/**
 * Resolves the base name of a dual-mode streaming method's split params types (F14), which its
 * params argument is typed as the union of.
 *
 * @param method - the method.
 * @returns `IMethodStreamingModel.paramsBaseName` when TypeScript streams the method in dual mode
 *   and its discriminator is a params field; `null` for any other method, whose params type is its
 *   own.
 */
export const resolveSplitParamsBase = (method: IMethodModel): string | null => {
  const streaming = findWrittenStreaming(method);
  const discriminator = streaming?.paramDiscriminator ?? null;
  return discriminator === null || findDiscriminatorField(method, discriminator) === undefined
    ? null
    : (streaming?.paramsBaseName ?? null);
};

/**
 * Lists the handlers one loop of the streaming template can reach (F14 contract 2, M2-Q41): an
 * `event` handler only where items have an event name, and nothing after the first fallthrough
 * handler, which matches anything.
 *
 * @param handlers - every handler, in declared order.
 * @param hasEventName - whether the loop's items have an event name: `true` for SSE, `false` for a
 *   JSON Lines line.
 * @returns the reachable handlers, in order.
 */
export const listReachedHandlers = (
  handlers: readonly IStreamingHandlerModel[],
  hasEventName: boolean,
): IStreamingHandlerModel[] => {
  const applied = handlers.filter(({ match }) => match !== StreamingMatch.event || hasEventName);
  const fallthroughIndex = applied.findIndex(({ match }) => match === StreamingMatch.fallthrough);
  return fallthroughIndex === -1 ? applied : applied.slice(0, fallthroughIndex + 1);
};

/**
 * Whether a configured JSON Lines stream can yield anything: one of the handlers its line loop
 * reaches yields. The SDK-wide `Streaming/NoYieldHandler` checks the whole list, which an
 * event-type handler can satisfy although a line has no event name.
 *
 * @param handlers - every handler, in declared order.
 * @returns `true` when a reachable line handler yields.
 */
export const isLineYielded = (handlers: readonly IStreamingHandlerModel[]): boolean =>
  listReachedHandlers(handlers, false).some(({ action }) => action === StreamingAction.yield);

/**
 * Finds the discriminator field of a method TypeScript writes as a dual-mode stream (F14).
 *
 * @param method - the method.
 * @returns the params field its `param_discriminator` names; `undefined` for any other method.
 */
export const findWrittenDiscriminator = (method: IMethodModel): IParameterModel | undefined => {
  const discriminator = findWrittenStreaming(method)?.paramDiscriminator ?? null;
  return discriminator === null ? undefined : findDiscriminatorField(method, discriminator);
};

/**
 * Whether a method's success response is read as a stream, an event stream or JSON Lines (F14),
 * which the mock server has no serializer for.
 *
 * @param method - the method.
 * @returns `true` for an `sse` or `jsonl` response kind.
 */
export const isStreamRead = ({ responseKind }: IMethodModel): boolean =>
  responseKind === ResponseKind.sse || responseKind === ResponseKind.jsonl;

/**
 * Declares `<Base>NonStreaming` or `<Base>Streaming`: `<Base>Base` with the discriminator fixed
 * (AN-M2b 10).
 *
 * @param name - the mode interface's name.
 * @param base - the split params types' base name.
 * @param member - the discriminator member, `stream?: false;` or `stream: true;`.
 * @returns the interface declaration.
 */
export const buildModeInterface = (
  name: string,
  base: string,
  member: string,
): ITypeScriptDeclaration => ({
  kind: TypeScriptDeclarationKind.interface,
  name,
  isExported: true,
  docComment: null,
  heritage: `${base}Base`,
  members: [{ docComment: null, code: member }],
  initializer: null,
});

/**
 * Re-declares `<Base>NonStreaming` and `<Base>Streaming` in namespace `<Base>` through the file's
 * own module, as AN does for `MessageCreateParams` and Beta's (AN-M2b 10): first in the nested
 * types' namespace when it is `<Base>`, else in a namespace of their own, placed first.
 *
 * @param base - the split params types' base name.
 * @param nested - the params type's nested-type namespaces.
 * @param moduleAlias - the name the file imports itself as.
 * @returns the namespaces, with the two aliases.
 */
export const addModeAliases = (
  base: string,
  nested: readonly ITypeScriptDeclaration[],
  moduleAlias: string,
): ITypeScriptDeclaration[] => {
  const aliases = ['NonStreaming', 'Streaming'].map((mode) => ({
    docComment: null,
    code: `export type ${base}${mode} = ${moduleAlias}.${base}${mode};`,
  }));
  const holder = nested.find(({ name }) => name === base) ?? {
    kind: TypeScriptDeclarationKind.typeNamespace,
    name: base,
    isExported: true,
    docComment: null,
    heritage: null,
    members: [],
    initializer: null,
  };
  return [
    { ...holder, members: [...aliases, ...holder.members] },
    ...nested.filter((declaration) => declaration !== holder),
  ];
};
