/**
 * The Runscope API's base URL, used when `--api-url` is not given.
 *
 * @remarks
 * UNCONFIRMED: the base `https://api.runscope.com` is inferred (raw 10 section 1.4).
 */
export const runscopeApiBaseUrl = 'https://api.runscope.com';

/** How long one Runscope API request may take, in milliseconds. */
export const runscopeApiTimeoutMs = 30_000;

/** The `user-agent` header every Runscope API request carries. */
export const runscopeApiUserAgent = 'stainlex';

/**
 * The routes a bucket pull reads, each a GET below the API base URL.
 *
 * @remarks
 * Each route is UNCONFIRMED. Raw 10 section 1.4 names `/buckets/{key}/environments` and `.../tests/{id}/steps`
 * as known paths; the bucket's test list and a test's detail at `/buckets/{key}/tests` and
 * `/buckets/{key}/tests/{id}` are inferred from the `.../tests/{id}` part of those paths, and a test's schedules at
 * `/buckets/{key}/tests/{id}/schedules` from the same part and section 1.2's count of schedules per test. The key and
 * id are escaped as path segments.
 */
export const runscopeApiRoutes = {
  /** @param bucketKey - the bucket key. @returns the route of the bucket's test list. UNCONFIRMED. */
  tests: (bucketKey: string): string => `/buckets/${encodeURIComponent(bucketKey)}/tests`,
  /** @param bucketKey - the bucket key. @param testId - a test id. @returns the route of a test's detail. UNCONFIRMED. */
  test: (bucketKey: string, testId: string): string =>
    `/buckets/${encodeURIComponent(bucketKey)}/tests/${encodeURIComponent(testId)}`,
  /** @param bucketKey - the bucket key. @param testId - a test id. @returns the route of a test's schedules. UNCONFIRMED. */
  schedules: (bucketKey: string, testId: string): string =>
    `/buckets/${encodeURIComponent(bucketKey)}/tests/${encodeURIComponent(testId)}/schedules`,
  /** @param bucketKey - the bucket key. @returns the route of the bucket's shared environments. UNCONFIRMED. */
  environments: (bucketKey: string): string =>
    `/buckets/${encodeURIComponent(bucketKey)}/environments`,
} as const;
