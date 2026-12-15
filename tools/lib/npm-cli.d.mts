/**
 * Finds npm's CLI script beside the Node running this process, so npm runs through
 * `process.execPath` with no shell.
 *
 * @throws Error when this Node has no npm beside it.
 */
export function findNpmCli(): string;
