import { ParameterLocation } from '@stainlex/sdk-model';

/** The params argument's name when all its fields travel in the body, and the request option. */
export const bodyArgument = 'body';

/** The params argument's name when all its fields travel in the query, and the request option. */
export const queryArgument = 'query';

/**
 * The params argument's name when all its fields travel in one place, by that place, as Stainless
 * SDKs name it. A header is not here: its fields are always read from a `params` argument (the name
 * for a header-only params object is UNCONFIRMED), and a cookie is not written yet (F19, phase 2).
 */
export const paramsArgumentByLocation: ReadonlyMap<ParameterLocation, string> = new Map([
  [ParameterLocation.body, bodyArgument],
  [ParameterLocation.query, queryArgument],
]);

/**
 * The params argument's name when its fields travel in more than one place, or any of them builds
 * the path (reference SDK: `versions.retrieve(version, params)`).
 */
export const mixedParamsArgument = 'params';

/**
 * What a params field's doc comment starts with, by where the field travels, when the params
 * object mixes locations (reference SDK, AN, `typescript-output-observed.md`). The prefix is
 * followed by `: ` and the field's description (M2c task 114); a field with none keeps the bare
 * prefix, with no colon. The reference SDK writes both: `MitigationListParams.account_id` reads
 * `Path param: Cloudflare Account ID`, and `LogoMatchDownloadParams.account_id` reads `Path param`.
 */
export const paramDocPrefixByLocation: ReadonlyMap<ParameterLocation, string> = new Map([
  [ParameterLocation.path, 'Path param'],
  [ParameterLocation.query, 'Query param'],
  [ParameterLocation.body, 'Body param'],
  [ParameterLocation.header, 'Header param'],
]);
