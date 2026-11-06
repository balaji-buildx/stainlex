/**
 * The host suffix that marks a fixture origin, such as `https://api.conformance.invalid` (D70).
 *
 * @remarks
 * `.invalid` is reserved and never resolves (RFC 2606), so a request that escapes the driver's fetch
 * guard cannot reach a real host. The guard rewrites an origin with this suffix to the scripted
 * server's, and refuses any other.
 */
export const fixtureHostSuffix = '.conformance.invalid';

/**
 * How long one scenario's driver may run before it is killed and the scenario fails, in
 * milliseconds.
 */
export const scenarioTimeoutMs = 60_000;
