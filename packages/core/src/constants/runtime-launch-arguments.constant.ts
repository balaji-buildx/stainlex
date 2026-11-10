import { basename, extname } from 'node:path';

/**
 * The arguments a JS runtime needs before the driver script, keyed by the runtime's executable name
 * without its extension. Node and Bun run `<runtime> script.js` as it stands; Deno has no such form
 * that works, because a bare `deno script.js` runs with no permissions and the driver's first
 * `require` of its own sibling file then fails with `NotCapable` (read access), which reads like a
 * module-resolution error. The driver is a test harness whose network boundary is its own fetch and
 * `ws` guards, so `--allow-all` is the whole permission set it needs.
 */
const runtimeLaunchArguments: ReadonlyMap<string, readonly string[]> = new Map([
  ['deno', ['run', '--allow-all']],
]);

/**
 * Says what a runtime's command line starts with before the driver script.
 *
 * @param executable - the path of the runtime executable that runs the driver.
 * @returns the arguments to put before the script; none for a runtime that runs a script directly.
 */
export function resolveRuntimeLaunchArguments(executable: string): readonly string[] {
  return runtimeLaunchArguments.get(basename(executable, extname(executable)).toLowerCase()) ?? [];
}
