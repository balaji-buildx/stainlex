/** A loopback target whose `GET /ok` holds its answer until `release`, so nothing depends on timing (a test fixture shape). */
export interface IGatedTarget {
  /** `http://127.0.0.1:<port>`. */
  origin: string;
  /** Resolves once the first `GET /ok` has arrived. */
  arrived: Promise<void>;
  /** How many requests the target has received. */
  hits: () => number;
  /** Lets the held answers go out. */
  release: () => void;
}
