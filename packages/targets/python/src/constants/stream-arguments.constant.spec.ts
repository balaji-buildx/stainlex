import { ParameterLocation } from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import type { IPythonArgument } from '../interfaces/i-python-argument.js';
import type { IResourceStreamParts } from '../interfaces/i-resource-stream-parts.js';
import { orderStreamArguments } from './stream-arguments.constant.js';

/**
 * A keyword argument.
 *
 * @param name - its Python name.
 * @param isRequired - whether the caller must pass it.
 * @returns the argument.
 */
function toArgument(name: string, isRequired: boolean): IPythonArgument {
  return {
    name,
    annotation: { text: 'str', imports: [] },
    isRequired,
    location: ParameterLocation.body,
    description: null,
  };
}

/** A stream switched on by `stream`; only the discriminator is read. */
const stream: IResourceStreamParts = {
  discriminator: 'stream',
  event: { text: 'Event', imports: [] },
  streamingParamsTypeName: 'CreateParamsStreaming',
  nonStreamingParamsTypeName: 'CreateParamsNonStreaming',
};

/** The keyword arguments as the method has them, an optional one before the discriminator. */
const keywordArguments = [
  toArgument('model', true),
  toArgument('metadata', false),
  toArgument('stream', false),
  toArgument('top_k', false),
];

describe('orderStreamArguments (task 432-M)', () => {
  it('keeps the method order for the overload that declares the discriminator in place (A resources/completions.py:51-60@40155da)', () => {
    expect(orderStreamArguments(keywordArguments, stream, false).map(({ name }) => name)).toEqual([
      'model',
      'metadata',
      'stream',
      'top_k',
    ]);
  });

  it('moves the discriminator after the required arguments for the other overloads (A resources/completions.py:157-166,263-272@40155da)', () => {
    expect(orderStreamArguments(keywordArguments, stream, true).map(({ name }) => name)).toEqual([
      'model',
      'stream',
      'metadata',
      'top_k',
    ]);
  });
});
