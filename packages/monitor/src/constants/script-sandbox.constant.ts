import { denoPins } from './deno-pins.constant.js';

/** The most characters kept of a script's stdout and of its stderr (design §10). */
export const scriptOutputLimitChars = 65_536;

/** The V8 heap a script may use, in megabytes: `--max-old-space-size` (design §10, spike 904). */
export const scriptHeapLimitMb = 128;

/**
 * The exit codes Deno ends with when V8 reaches its heap limit: `3` as a shell reports it (spike 904 finding 4), and
 * `0x80000003` as Windows reports it to Node (task 957). Where V8 aborts with a signal instead, the stderr marker
 * below is what tells.
 */
export const denoHeapLimitExitCodes: readonly number[] = [3, 0x80000003];

/**
 * The signals a Deno process dies of when V8 aborts at its heap limit on Linux or macOS, where the abort is a signal
 * rather than an exit code: `SIGTRAP` or `SIGILL` from V8's immediate crash, `SIGABRT` from `abort()` (task 957 fix
 * round 1). Core's `ChildProcessService` reports them as `signal` with a `null` exit code.
 */
export const denoHeapLimitSignals: readonly string[] = ['SIGTRAP', 'SIGILL', 'SIGABRT'];

/** The line V8 prints on stderr when it reaches its heap limit (spike 904 finding 4). */
export const denoHeapLimitMarker = 'Fatal JavaScript out of memory';

/** The command that downloads Deno and seeds its script libraries (R2), named when the cache misses. */
export const denoSetupCommand = 'stainlex monitor setup';

/**
 * A host Deno's `--allow-net` may name: a DNS name or an IPv4 address, or a bracketed IPv6 address, with an optional
 * port. Anything else (a comma above all, which would add a host) is refused before Deno starts.
 */
export const allowedHostPattern =
  /^(?:[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?$/u;

/**
 * How long one before or after script may run, in milliseconds (design §10; Runscope's own limit is UNCONFIRMED).
 * The step executor cuts it to the step's timeout, which the check runner has already cut to the check's deadline.
 */
export const scriptTimeoutMs = 5_000;

/**
 * How long Deno may take to start before the script runs, in milliseconds, added to the process timeout and never to
 * the script's own limit (F48, appendix K). A cold start (the first run after boot, or a loaded machine) was measured
 * at 5 to 9 s; the shim bounds the script itself by `timeoutMs`, so this allowance only widens the process's kill
 * time, which the check's deadline still cuts.
 */
export const denoStartupAllowanceMs = 15_000;

/** The prefix of the temporary directory each script run writes its copy of the pinned lock into (R-18). */
export const scriptLockDirectoryPrefix = 'stainlex-deno-run-';

/**
 * What a script's `import()` of a package outside the pinned lock rejects with over the cache a frozen setup writes,
 * where Deno cannot re-resolve the graph offline (task 1132 review, observed on Deno 2.9.8):
 * `TypeError: Failed loading https://registry.npmjs.org/left-pad for package "left-pad"`. Anchored to that whole shape,
 * so a script's own error that merely mentions "Failed loading" keeps its message. Over a cache holding every
 * package's metadata the same import rejects with `denoLockOutOfDateMarker` instead.
 */
export const denoPackageLoadFailurePattern =
  /^TypeError: Failed loading https?:\/\/\S+ for package "[^"]+"/u;

/**
 * The fixed reason of a script that imports a package the pinned lock lacks (R-18, task 1132 review). Deno's own line
 * names `--frozen=false`, a remedy the user must not apply, and setup cannot add a package the pins lack.
 */
export const outOfLockImportReason = `the script imports a package outside the pinned script libraries (${denoPins.libraries
  .map(({ specifier }) => specifier)
  .join(', ')})`;
