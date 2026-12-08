import {
  type IMethodModel,
  type IMethodStreamingModel,
  type IStreamingHandlerModel,
  StreamFormat,
  StreamingAction,
  StreamingMatch,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { listReachedHandlers, UnwritableSdkModelException } from '@stainlex/writer-kit';

import { pythonImports } from '../constants/python-imports.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import type { IMethodBodySource } from '../interfaces/i-method-body-source.js';
import type { IPythonAnnotation } from '../interfaces/i-python-annotation.js';
import type { IResourceStreamParts } from '../interfaces/i-resource-stream-parts.js';
import type { IResourceStreamSource } from '../interfaces/i-resource-stream-source.js';
import type { IRefusalCheck } from '../interfaces/i-refusal-check.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { PythonAnnotationService } from './python-annotation.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/** Why a server-sent event stream no param switches on is refused, re-owned on F22 (task 437). */
const switchlessRefusal = 'a stream no param switches on, which no pinned Python SDK shows';

/**
 * Reads the stream of a resource method. Two shapes are written, each from A alone, so each rests on
 * one SDK:
 * - a server-sent event stream a param switches on, which the method writes as three `@overload`
 *   signatures and a `@required_args` implementation
 *   (`wiki/03-stainless-reference/python-output-observed-v1-2.md`, topic 7;
 *   `A resources/completions.py:48,154,260,366@40155da`, the same shape at
 *   `A resources/messages/messages.py:103,385,667,949@40155da`);
 * - a JSON Lines stream (task 437), which the method returns and casts to as `JSONLDecoder[Event]`,
 *   `AsyncJSONLDecoder[Event]` in the async twin, passing `stream=True`
 *   (`A resources/messages/batches.py:278-327,581-630@40155da`, a bannered file; the decoder import
 *   `:19`). Its keyword arguments are written as any method's: A's beta twin takes one, `betas`
 *   (`A resources/beta/messages/batches.py:352-363@40155da`), a header parameter, which stays refused
 *   with every header parameter (`ResourceMethodPartsService`, task 436). The wrappers list the method
 *   in the beta file (`A resources/beta/messages/batches.py:826,850,874,898@40155da`); the non-beta
 *   file leaves it out of them (`A resources/messages/batches.py:633-714@40155da`). A's method first
 *   retrieves the batch for its `results_url` and sends `Accept: application/binary`; both are A's
 *   API's own and are not written (UNCONFIRMED).
 *
 * @remarks
 * Refused (`Unsupported/NotYetWritten`), UNCONFIRMED because A shows none of them: a stream skipped
 * for Python, and events that are not a declared model. For a server-sent event stream: one no param
 * switches on (re-owned on F22, task 437: no pinned Python SDK shows a generated one), a streaming
 * method with path parameters or with no required argument, and a discriminator that is not an
 * optional keyword argument. For a JSON Lines stream: a param switch; and, stainlex's own reading of
 * MB-1, a response with no `streaming` block in an SDK whose `on_event` rules change how a line is
 * read, since the decoder applies the SDK-wide rules to every line while such a response is read
 * plain.
 */
export class ResourceStreamPartsService {
  /**
   * @param pythonAnnotationService - types the events.
   * @param pythonNamingService - names the split params types.
   */
  constructor(
    private readonly pythonAnnotationService: PythonAnnotationService,
    private readonly pythonNamingService: PythonNamingService,
  ) {}

  /**
   * Reads one method's stream a param switches on.
   *
   * @param method - the method.
   * @param source - its arguments and scope.
   * @returns the stream, or `null` for a method that does not stream or streams JSON Lines.
   * @throws UnwritableSdkModelException for a stream the writer does not write yet.
   */
  findStreamParts(
    method: IMethodModel,
    source: IResourceStreamSource,
  ): IResourceStreamParts | null {
    const { streaming, paramsTypeName } = method;
    if (streaming === null || streaming.format === StreamFormat.jsonl) {
      return null;
    }
    const { eventType, paramDiscriminator } = streaming;
    const refusal = this.findStreamRefusal(streaming, source);
    if (
      refusal !== null ||
      paramDiscriminator === null ||
      paramsTypeName === null ||
      eventType.kind !== TypeReferenceKind.model
    ) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        source.scope.subject,
        refusal ?? switchlessRefusal,
      );
    }
    const names = this.pythonNamingService.toStreamingSplitNames(paramsTypeName);
    return {
      discriminator: paramDiscriminator,
      event: this.pythonAnnotationService.toAnnotation(eventType, {
        ...source.scope,
        side: PythonTypeSide.model,
      }),
      streamingParamsTypeName: names.streaming,
      nonStreamingParamsTypeName: names.nonStreaming,
    };
  }

  /**
   * Reads what a JSON Lines method returns and casts to: `JSONLDecoder[Event]`, or
   * `AsyncJSONLDecoder[Event]` in the async twin, with the decoder's and the event's imports.
   *
   * @param method - the method.
   * @param source - its keyword arguments, scope and context: whether it is the async twin's, and
   *   the SDK's `on_event` handlers.
   * @returns the decoder type, or `null` for a method that does not stream JSON Lines.
   * @throws UnwritableSdkModelException for a JSON Lines stream the writer does not write yet.
   */
  findJsonLinesResponse(method: IMethodModel, source: IMethodBodySource): IPythonAnnotation | null {
    const { streaming } = method;
    if (streaming?.format !== StreamFormat.jsonl) {
      return null;
    }
    const refusal = this.findJsonLinesRefusal(streaming, source);
    if (refusal !== null || streaming.eventType.kind !== TypeReferenceKind.model) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        source.scope.subject,
        refusal ?? 'stream events that are not a declared model',
      );
    }
    const event = this.pythonAnnotationService.toAnnotation(streaming.eventType, {
      ...source.scope,
      side: PythonTypeSide.model,
    });
    const { isAsync } = source.context;
    const decoder = isAsync ? 'AsyncJSONLDecoder' : 'JSONLDecoder';
    return {
      text: `${decoder}[${event.text}]`,
      imports: [
        isAsync ? pythonImports.asyncJsonlDecoder : pythonImports.jsonlDecoder,
        ...event.imports,
      ],
    };
  }

  /**
   * Says why a JSON Lines stream cannot be written (see the class remarks).
   *
   * @returns the first reason, or `null` when it can.
   */
  private findJsonLinesRefusal(
    streaming: IMethodStreamingModel,
    source: IMethodBodySource,
  ): string | null {
    const { eventType } = streaming;
    const isDeclaredEvent =
      eventType.kind === TypeReferenceKind.model && source.scope.modelsByName.has(eventType.name);
    const refusals: readonly IRefusalCheck[] = [
      {
        isRefused: streaming.excludedTargets.includes(pythonTarget),
        reason: 'streaming skipped for Python',
      },
      { isRefused: !isDeclaredEvent, reason: 'stream events that are not a declared model' },
      {
        isRefused: streaming.paramDiscriminator !== null,
        reason: 'a JSON Lines stream a param switches on, which no pinned Python SDK shows',
      },
      {
        isRefused: !streaming.isConfigured && this.hasLineRules(source.context.streamingHandlers),
        reason:
          'a JSON Lines response with no streaming block beside on_event rules that change how its lines are read',
      },
    ];
    return refusals.find(({ isRefused }) => isRefused)?.reason ?? null;
  }

  /**
   * Says whether the SDK's `on_event` rules read a JSON Lines line otherwise than the plain read:
   * any rule a line can reach but a lone fallthrough `yield` with no `error_property`, and also no
   * reachable rule at all (every rule an `event` match), which would drop every line.
   */
  private hasLineRules(handlers: readonly IStreamingHandlerModel[]): boolean {
    const reached = listReachedHandlers(handlers, false);
    const [first] = reached;
    const isPlainRead =
      reached.length === 1 &&
      first?.match === StreamingMatch.fallthrough &&
      first.action === StreamingAction.yield &&
      first.errorProperty === null;
    return !isPlainRead;
  }

  /**
   * Says why a stream a param switches on cannot be written (see the class remarks).
   *
   * @returns the first reason, or `null` when it can.
   */
  private findStreamRefusal(
    streaming: IMethodStreamingModel,
    source: IResourceStreamSource,
  ): string | null {
    const { eventType, paramDiscriminator } = streaming;
    const { keywordArguments, scope } = source;
    const discriminatorArgument = keywordArguments.find(({ name }) => name === paramDiscriminator);
    const isDeclaredEvent =
      eventType.kind === TypeReferenceKind.model && scope.modelsByName.has(eventType.name);
    const refusals: readonly IRefusalCheck[] = [
      {
        isRefused: streaming.excludedTargets.includes(pythonTarget),
        reason: 'streaming skipped for Python',
      },
      { isRefused: paramDiscriminator === null, reason: switchlessRefusal },
      { isRefused: !isDeclaredEvent, reason: 'stream events that are not a declared model' },
      {
        isRefused: source.pathArgumentNames.length > 0,
        reason: 'a streaming method with path parameters',
      },
      {
        isRefused: !keywordArguments.some(({ isRequired }) => isRequired),
        reason: 'a streaming method with no required argument',
      },
      {
        isRefused: discriminatorArgument?.isRequired !== false,
        reason: 'a discriminator that is no optional argument',
      },
    ];
    return refusals.find(({ isRefused }) => isRefused)?.reason ?? null;
  }
}
