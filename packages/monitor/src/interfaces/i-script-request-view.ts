/**
 * The request as a script sees it, the shim's `request` (F48, appendix D.1).
 *
 * @remarks
 * The members are the ten raw 11 §3.1 lists for Runscope's `request`, in stainlex's camelCase; the shim exposes them
 * under Runscope's names (`size_bytes`), task 957. Every multi-valued map holds arrays, as Runscope's does.
 */
export interface IScriptRequestView {
  /** The body as text. */
  body: string;
  /** The form parameters. */
  form: Record<string, string[]>;
  /** The headers. */
  headers: Record<string, string[]>;
  /** The host. */
  host: string;
  /** The HTTP method. */
  method: string;
  /** The URL query parameters. */
  params: Record<string, string[]>;
  /** The URL path. */
  path: string;
  /** `http` or `https`. */
  scheme: string;
  /** The body's size in bytes; read-only to the script. */
  sizeBytes: number;
  /** The whole URL. */
  url: string;
}
