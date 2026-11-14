import {
  type IMethodModel,
  type IMethodStreamingModel,
  StreamFormat,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';
import type { IResourceStreamParts } from '../interfaces/i-resource-stream-parts.js';
import type { IResourceStreamSource } from '../interfaces/i-resource-stream-source.js';
import type { IRefusalCheck } from '../interfaces/i-refusal-check.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { PythonAnnotationService } from './python-annotation.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Reads the stream of a resource method a param switches to streaming, which the method writes as
 * three `@overload` signatures and a `@required_args` implementation
 * (`wiki/03-stainless-reference/python-output-observed-v1-2.md`, topic 7;
 * `A resources/completions.py:48,154,260,366@40155da`, the same shape at
 * `A resources/messages/messages.py:103,385,667,949@40155da`). A alone shows the shape, so it rests
 * on one SDK.
 *
 * @remarks
 * Refused (`Unsupported/NotYetWritten`): a JSON Lines stream, whose trigger is UNCONFIRMED (topic 7;
 * its decoder is task 407's); and, UNCONFIRMED because A shows none of them, a stream skipped for
 * Python, a stream no param switches on, events that are not a declared model, a streaming method with
 * path parameters or with no required argument, and a discriminator that is not an optional keyword
 * argument.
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
   * Reads one method's stream.
   *
   * @param method - the method.
   * @param source - its arguments and scope.
   * @returns the stream, or `null` for a method that does not stream.
   * @throws UnwritableSdkModelException for a stream the writer does not write yet.
   */
  findStreamParts(
    method: IMethodModel,
    source: IResourceStreamSource,
  ): IResourceStreamParts | null {
    const { streaming, paramsTypeName } = method;
    if (streaming === null) {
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
        refusal ?? 'a stream no param switches on',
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
   * Says why a stream cannot be written (see the class remarks).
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
        isRefused: streaming.format === StreamFormat.jsonl,
        reason: 'a JSON Lines stream (task 407)',
      },
      {
        isRefused: streaming.excludedTargets.includes(pythonTarget),
        reason: 'streaming skipped for Python',
      },
      { isRefused: paramDiscriminator === null, reason: 'a stream no param switches on' },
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
