/**
 * The parts of the Node and Deno globals this module reads. Either may be absent, as in a browser or
 * an edge runtime, so neither is assumed.
 */
type EnvironmentGlobals = {
  process?: { env?: Record<string, string | undefined> | undefined } | undefined;
  Deno?: { env?: { get?: (name: string) => string | undefined } | undefined } | undefined;
};

/**
 * Returns an environment variable's value with surrounding whitespace removed, from Node's `process`
 * or Deno's `Deno.env`, whichever the runtime has.
 *
 * An unset, empty or unreadable variable gives `undefined`, so a caller's default applies.
 */
export const readEnv = (env: string): string | undefined => {
  const globals: EnvironmentGlobals = globalThis;
  const value = globals.process?.env?.[env] ?? globals.Deno?.env?.get?.(env);
  const trimmed = value?.trim();
  return trimmed === '' ? undefined : trimmed;
};
