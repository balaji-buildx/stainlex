/**
 * How long a child process is given to stop after a polite `SIGTERM` before everything left in its
 * process group is killed with `SIGKILL` (POSIX). Three seconds.
 *
 * @remarks
 * Long enough for a test runner such as Jest to stop its own workers, short enough that an
 * interrupted `stainlex build` ends promptly. A caller that runs stainlex itself as a child (the
 * end-to-end suite) must give stainlex a longer grace than this, so stainlex can clean up its own
 * children before it is killed.
 */
export const childProcessKillGraceMs = 3_000;
