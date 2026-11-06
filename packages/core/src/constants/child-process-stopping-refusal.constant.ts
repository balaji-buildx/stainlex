/**
 * Why `ChildProcessService` starts no process once `stopAll` has been called: the `spawnError` of
 * every run it refuses, which a caller compares to tell a stop from a failure (unconfirmed name).
 */
export const childProcessStoppingRefusal = 'stainlex is stopping, so no new command is started';
