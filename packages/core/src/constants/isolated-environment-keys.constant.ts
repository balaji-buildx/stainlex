/**
 * The variables an isolated child process keeps from stainlex's own environment, matched
 * case-insensitively (D70 layer 4) (unconfirmed name).
 *
 * @remarks
 * The minimum a Node child needs to start and to find temporary space on every platform: `PATH`,
 * `SYSTEMROOT` (Windows will not load its networking or crypto libraries without it), `TEMP` and
 * `TMP`. Everything else, `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and `NODE_OPTIONS` among it, is
 * dropped, so a conformance driver sees exactly its scenario's `client.env` on top of these.
 */
export const isolatedEnvironmentKeys: readonly string[] = ['PATH', 'SYSTEMROOT', 'TEMP', 'TMP'];
