import { gcsPathScheme } from '../constants/gcp-endpoint.constant.js';
import type { IGcsLocation } from '../interfaces/i-gcs-location.js';

/**
 * Whether a path points into Cloud Storage; the routing stores send these to it and every other path to disk.
 *
 * @param path - a state file, report file or report directory.
 * @returns `true` for a path that starts with `gs://`.
 */
export function isGcsPath(path: string): boolean {
  return path.startsWith(gcsPathScheme);
}

/**
 * Splits a `gs://<bucket>/<name>` path.
 *
 * @param path - the path.
 * @returns the bucket and the name, without a trailing slash; `null` when the path has no bucket.
 */
export function parseGcsPath(path: string): IGcsLocation | null {
  if (!isGcsPath(path)) {
    return null;
  }
  const rest = path.slice(gcsPathScheme.length).replace(/\/+$/, '');
  const slash = rest.indexOf('/');
  const bucket = slash === -1 ? rest : rest.slice(0, slash);
  return bucket === '' ? null : { bucket, name: slash === -1 ? '' : rest.slice(slash + 1) };
}
