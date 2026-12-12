/**
 * The variables an isolated child process keeps from the function's environment, matched case-insensitively: the
 * minimum a program needs to start and find temporary space (core's `isolatedEnvironmentKeys`, which a runtime with no
 * core cannot import).
 */
export const isolatedEnvironmentKeys: readonly string[] = ['PATH', 'SYSTEMROOT', 'TEMP', 'TMP'];
