import { HttpMethod } from '@stainlex/sdk-model';

/**
 * The resource base's verb for each HTTP method it binds (`A _resource.py:17-21@40155da`).
 */
export const verbByHttpMethod: ReadonlyMap<HttpMethod, string> = new Map([
  [HttpMethod.get, '_get'],
  [HttpMethod.post, '_post'],
  [HttpMethod.patch, '_patch'],
  [HttpMethod.put, '_put'],
  [HttpMethod.delete, '_delete'],
]);
