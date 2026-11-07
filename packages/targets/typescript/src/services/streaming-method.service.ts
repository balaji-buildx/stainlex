import { type IMethodModel, ResponseKind, StreamFormat } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import {
  findDiscriminatorField,
  findWrittenStreaming,
  isDecodedAsJsonLines,
} from '../constants/streaming-method.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { IStreamingCall } from '../interfaces/i-streaming-call.js';
import type { IStreamingCallSource } from '../interfaces/i-streaming-call-source.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The response kinds a method that does not stream in TypeScript reads as an unread `Response`. */
const binaryReadKinds: readonly ResponseKind[] = [
  ResponseKind.binary,
  ResponseKind.sse,
  ResponseKind.jsonl,
];

/**
 * Writes how a streaming method (F14) is called and typed, in the reference SDK's forms (AN-M2b
 * 9–10), for `ResourceMethodService`, which writes the rest of the method.
 *
 * @remarks
 * - **Dual mode** (`param_discriminator` set): three overloads, the `<Base>NonStreaming` params
 *   resolving to `APIPromise<R>`, the `<Base>Streaming` ones to `APIPromise<Stream<E>>` and the
 *   `<Base>Base` ones to `APIPromise<Stream<E> | R>`, then the implementation over `<Base>`, whose
 *   call passes `stream: body.stream ?? false` and is cast to `APIPromise<R> | APIPromise<Stream<E>>`.
 * - **Always streaming** (`param_discriminator: null`): one signature returning
 *   `APIPromise<Stream<E>>`, with `stream: true`.
 * - **JSON Lines with no block** (MB-1): `APIPromise<JSONLDecoder<E>>`, unwrapped from the unread
 *   response with `JSONLDecoder.fromResponse`, with `stream: true` and `__binaryResponse: true` as
 *   the reference SDK sends them.
 * - **JSON Lines with a block**: `APIPromise<Stream<E>>` through `Stream.fromReadableStream`, so the
 *   SDK's line handlers apply (M2-Q41; stainlex's route, UNCONFIRMED: the reference SDK shows only
 *   MB-1's).
 *
 * `E` is the event type's inferred name, else the event type itself. A stream whose `skip` leaves
 * TypeScript out is read as an unread `Response`, as an unconfigured event stream is (MB-2).
 */
export class StreamingMethodService {
  /**
   * @param typeDeclarationService - writes the event type.
   * @param typeScriptNamingService - writes the discriminator's property key.
   */
  constructor(
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly typeScriptNamingService: TypeScriptNamingService,
  ) {}

  /**
   * Lists the options entries that say how the response is read, written last in the options.
   *
   * @param method - the method.
   * @param paramsArgument - the params argument's name, from which a dual-mode call reads its
   *   discriminator; `null` when there is none.
   * @returns `stream` (and `__binaryResponse` for JSON Lines) for a streaming method;
   *   `__binaryResponse: true` for a response read unread; none for a JSON or text response.
   */
  listReadEntries(method: IMethodModel, paramsArgument: string | null): string[] {
    const streaming = findWrittenStreaming(method);
    if (streaming === null) {
      return binaryReadKinds.includes(method.responseKind) ? ['__binaryResponse: true'] : [];
    }
    if (streaming.format === StreamFormat.jsonl) {
      return ['stream: true', '__binaryResponse: true'];
    }
    const discriminator = streaming.paramDiscriminator;
    return discriminator === null
      ? ['stream: true']
      : [`stream: ${this.renderDiscriminator(method, discriminator, paramsArgument)} ?? false`];
  }

  /**
   * Writes how a dual-mode call reads its discriminator from the params argument:
   * `body.stream`, or `body['a-key']` for a key that is no identifier.
   *
   * @param method - the method.
   * @param discriminator - its `param_discriminator`.
   * @param paramsArgument - the params argument's name.
   * @returns the expression.
   */
  private renderDiscriminator(
    method: IMethodModel,
    discriminator: string,
    paramsArgument: string | null,
  ): string {
    const name = findDiscriminatorField(method, discriminator)?.name ?? discriminator;
    const key = this.typeScriptNamingService.toPropertyKey(name);
    return `${paramsArgument ?? ''}${key === name ? `.${key}` : `[${key}]`}`;
  }

  /**
   * Writes a streaming method's overloads, return type and call.
   *
   * @param source - what the method's writer has written: its name, signature, params argument,
   *   non-streaming result and plain call.
   * @returns the call parts, in the form the method's mode takes.
   * @throws UnwritableSdkModelException as a narrowing guard only: a dual-mode method whose
   *   discriminator is a params field has a params argument and a base name, and
   *   `MethodShapeService.listMethodShapes` refuses any other first.
   */
  renderStreamingCall(source: IStreamingCallSource): IStreamingCall {
    const { streaming, call } = source;
    const eventType =
      streaming.eventTypeName ??
      this.typeDeclarationService.renderType(streaming.eventType, source.responseScope);
    const streamType = `Stream<${eventType}>`;
    if (isDecodedAsJsonLines(streaming)) {
      return {
        overloads: [],
        returnType: `APIPromise<JSONLDecoder<${eventType}>>`,
        call: `${call}._thenUnwrap((_, props) => JSONLDecoder.fromResponse(props.response, props.controller))`,
      };
    }
    if (streaming.format === StreamFormat.jsonl) {
      return {
        overloads: [],
        returnType: `APIPromise<${streamType}>`,
        call: `${call}._thenUnwrap((_, props) => Stream.fromReadableStream(props.response.body, props.controller))`,
      };
    }
    if (streaming.paramDiscriminator === null) {
      return { overloads: [], returnType: `APIPromise<${streamType}>`, call };
    }
    return this.renderDualModeCall(source, streamType);
  }

  /**
   * Writes a dual-mode method's three overloads and its implementation's return type and cast call.
   *
   * @param source - the method's written parts.
   * @param streamType - `Stream<E>`.
   * @returns the call parts.
   */
  private renderDualModeCall(source: IStreamingCallSource, streamType: string): IStreamingCall {
    const { streaming, methodName, signature, paramsArgument, responseType } = source;
    const base = streaming.paramsBaseName;
    if (paramsArgument === null || base === null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `method ${methodName}`,
        'a dual-mode stream with no params to switch it',
      );
    }
    const leading = signature.slice(0, -2);
    const options = signature.at(-1) ?? '';
    const overload = (paramsType: string, returnType: string): string =>
      `${methodName}(${[...leading, `${paramsArgument}: ${paramsType}`, options].join(', ')}): ${returnType};`;
    const returnType = `APIPromise<${responseType}> | APIPromise<${streamType}>`;
    return {
      overloads: [
        overload(`${base}NonStreaming`, `APIPromise<${responseType}>`),
        overload(`${base}Streaming`, `APIPromise<${streamType}>`),
        overload(`${base}Base`, `APIPromise<${streamType} | ${responseType}>`),
      ],
      returnType,
      call: `${source.call} as ${returnType}`,
    };
  }
}
