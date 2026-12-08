import type { IObjectTypeReference } from '@stainlex/sdk-model';

/**
 * What of an inline object or a declared model `PythonTestValueTypeReader` rewrites as Python's
 * params `TypedDict` declares it: its properties, and its constraints.
 */
export type IPythonWrittenObject = Pick<IObjectTypeReference, 'properties' | 'objectConstraints'>;
