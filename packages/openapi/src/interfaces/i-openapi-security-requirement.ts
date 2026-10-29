/**
 * One security requirement: scheme names, each with the scopes it needs. An empty object means
 * "no authentication".
 */
export type OpenApiSecurityRequirement = Record<string, string[]>;
