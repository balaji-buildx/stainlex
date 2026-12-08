import type { IPythonArgument } from '../interfaces/i-python-argument.js';
import type { IResourceStreamParts } from '../interfaces/i-resource-stream-parts.js';

/**
 * Orders the keyword arguments as one streaming signature declares them: as the method has them, or
 * with the discriminator moved after the required ones. The overload's docstring lists its `Args:`
 * in the same order (`A resources/completions.py:57,111,161,209@40155da`).
 *
 * @param keywordArguments - the method's keyword arguments, the required ones first.
 * @param stream - the stream, whose discriminator is one of them.
 * @param isAfterRequired - whether this signature puts the discriminator after the required ones.
 * @returns the arguments in this signature's order.
 */
export function orderStreamArguments(
  keywordArguments: readonly IPythonArgument[],
  stream: IResourceStreamParts,
  isAfterRequired: boolean,
): IPythonArgument[] {
  if (!isAfterRequired) {
    return [...keywordArguments];
  }
  const isDiscriminator = ({ name }: IPythonArgument): boolean => name === stream.discriminator;
  const others = keywordArguments.filter((argument) => !isDiscriminator(argument));
  return [
    ...others.filter(({ isRequired }) => isRequired),
    ...keywordArguments.filter(isDiscriminator),
    ...others.filter(({ isRequired }) => !isRequired),
  ];
}
