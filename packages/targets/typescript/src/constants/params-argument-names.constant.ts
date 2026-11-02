import { ParameterLocation } from '@stainlex/sdk-model';

/** The params argument's name, by where its fields travel, as Stainless SDKs name it. */
export const paramsArgumentByLocation: ReadonlyMap<ParameterLocation, string> = new Map([
  [ParameterLocation.body, 'body'],
  [ParameterLocation.query, 'query'],
]);
