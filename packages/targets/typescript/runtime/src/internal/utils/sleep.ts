/**
 * Resolves after `ms` milliseconds. The retry loop waits between attempts with it.
 */
export const sleep = (ms: number): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, ms));
