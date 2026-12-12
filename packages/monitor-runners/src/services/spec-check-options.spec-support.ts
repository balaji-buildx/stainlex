/** What a spec's check file holds beyond its name (a test fixture shape). */
export interface ISpecCheckOptions {
  /** The check's name. */
  name: string;
  /** The request's absolute URL; defaults to `https://example.test/ok`. */
  url?: string;
  /** The request's path, which replaces the URL. */
  path?: string;
  /** The status the check asserts; defaults to 200. */
  status?: number;
  /** Whether the check routes to the `SLACK_HOOK` webhook. */
  isRouted?: boolean;
  /** A `before` script source. */
  script?: string;
}
