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

/**
 * The folder under a built fixture's root that holds one folder per scenario run, `runs/<runKey>/`:
 * the driver's input and report, the file arguments under `files/`, and a `downloadToFile` download.
 */
export const runsDirectoryName = 'runs';

/** The folder under `runs/<runKey>/` that the scenario runner writes a scenario's file arguments to. */
export const filesDirectoryName = 'files';
