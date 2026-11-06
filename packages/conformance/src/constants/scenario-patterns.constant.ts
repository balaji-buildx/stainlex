/**
 * A scenario id and a fixture name: lower-case words joined by single hyphens. A scenario's file name
 * is its id; a fixture's directory name is its name.
 */
export const scenarioIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The flags every `pattern` matcher is compiled with: none, so a pattern is a plain ECMAScript regular
 * expression, anchored by its author. The loader compiles each pattern with these to refuse an invalid
 * one at load, and the request-log comparison (Task 13) must use the same flags.
 */
export const matcherPatternFlags = '';
