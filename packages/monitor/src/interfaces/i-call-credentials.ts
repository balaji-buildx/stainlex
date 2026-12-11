/**
 * The credentials a `call` step sends, read from the environment at run time (F11).
 */
export interface ICallCredentials {
  /** Headers to add, names lower case. */
  headers: Record<string, string>;
  /** Query parameters to add. */
  query: Record<string, string>;
  /** Cookies to add, as `name` and value. */
  cookies: Record<string, string>;
  /** `env.NAME` for each environment variable the chosen alternative needs and no source holds. */
  unresolvedNames: readonly string[];
}
