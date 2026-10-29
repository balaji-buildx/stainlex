import { HttpMethod } from '@stainlex/sdk-model';

/**
 * The HTTP methods the generated client has a helper for, `client.get(path, options)` and so on, in
 * lithic-node's order. Each helper is named after its method.
 *
 * @remarks
 * Declared once: the client class writes one helper per entry, and a resource method calls the
 * helper of its own HTTP method, so a method with no helper here cannot be written. The runtime's
 * `HTTPMethod` type is SDK code and keeps its own copy.
 */
export const clientHttpHelperMethods: readonly HttpMethod[] = [
  HttpMethod.get,
  HttpMethod.post,
  HttpMethod.patch,
  HttpMethod.put,
  HttpMethod.delete,
];
