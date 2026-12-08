import type { IPinnedSource } from '../../parity/interfaces/i-pinned-source.js';
import type { IReferenceConfigPin } from './i-reference-config-pin.js';

/**
 * One pinned reference-SDK fixture: the contents of `test/reference/<fixture>/reference.json`, the
 * same shape as `test/parity/anthropic-0.85.0/reference.json` (M4 task 302).
 *
 * @remarks
 * Every file is pinned by SHA-256 and read only by `pnpm reference:fetch`; nothing fetched is committed
 * or executed. The `tests` source's `cacheDirectory` is a path below `test/reference/.cache/`.
 */
export interface IReferenceFixture {
  /**
   * Where the OpenAPI spec is downloaded from (a pinned archive URL when the live one is gone). The
   * three spec fields are all present or all absent: a fixture whose spec cannot be recovered
   * (openai-python, knock-go) is pinned for its source tree alone.
   */
  specUrl?: string;
  /** The SHA-256 of the spec after any gzip decoding, as lower-case hex. */
  specSha256?: string;
  /** The spec's file name below `test/reference/.cache/`. */
  specCacheFile?: string;
  /**
   * The Stainless config, when it is pinned fetch-only because its repository declares no licence;
   * a fixture whose config is committed leaves it out.
   */
  config?: IReferenceConfigPin;
  /** The reference repository: its commit, the include rules and the pinned files. */
  tests: IPinnedSource;
}
