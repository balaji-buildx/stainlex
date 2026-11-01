import type { IOpenApiSchema } from '@stainlex/openapi';

/** One `$ref`'d component schema about to be registered as a shared type under normalizer V2. */
export interface ISharedTypeSource {
  /** The `$ref` value, for example `#/components/schemas/Address`. */
  reference: string;
  /** The component schema's name as written, for example `Address`. */
  componentName: string;
  /** The type name it would take, PascalCased, before any clash is resolved. */
  name: string;
  /** The schema the reference resolves to, which the shared type is defined from. */
  target: IOpenApiSchema;
  /** The pointer of the use that registers it, which locates a name clash. */
  jsonPointer: string;
}
