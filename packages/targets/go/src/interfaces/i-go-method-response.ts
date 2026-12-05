import type { IObjectTypeReference } from '@stainlex/sdk-model';

/**
 * A method's own response struct (`ResponseTypeService.toMethodResponse`): the JSON object it answers
 * with that no config model declares, and the struct's name, `<Prefix><Method>Response`.
 */
export interface IGoMethodResponse {
  /** The struct's Go type name, for example `HealthCheckResponse`. */
  name: string;
  /** The object the method answers with. */
  type: IObjectTypeReference;
}
