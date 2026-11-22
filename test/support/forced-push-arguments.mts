/**
 * The one lease stainlex may send: a compare-and-swap on one branch at a full commit id, used only to
 * delete a conflict review branch (F37, ON-48).
 */
const leasedDeletePattern = /^--force-with-lease=refs\/heads\/[^:]+:[0-9a-f]{40}$/u;

/** A short-option cluster that holds `-f`, such as `-f`, `-fu` or `-uf`. */
const shortForcePattern = /^-[A-Za-z]*f[A-Za-z]*$/u;

/** Long options that overwrite remote refs as a forced push does. */
const overwritingOptions: readonly string[] = ['--mirror'];

/** The git options before the subcommand that take their value as the next argument. */
const separateValueOptions: readonly string[] = [
  '-c',
  '-C',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--config-env',
  '--super-prefix',
];

/**
 * Finds the arguments of a `git push` in a whole git command line, skipping the options before the
 * subcommand (`-c key=value`, `-C <dir>`, `--git-dir=<dir>`, `--no-pager` and the like).
 *
 * @param gitArgs - every argument git was started with.
 * @returns the arguments from `push` on, or `null` when the subcommand is not `push`.
 */
export function findPushArguments(gitArgs: readonly string[]): readonly string[] | null {
  let index = 0;
  while (index < gitArgs.length && (gitArgs[index] ?? '').startsWith('-')) {
    index += separateValueOptions.includes(gitArgs[index] ?? '') ? 2 : 1;
  }
  return gitArgs[index] === 'push' ? gitArgs.slice(index) : null;
}

/**
 * Lists the arguments of one `git push` that would force it (F37 acceptance 5: never force-push).
 *
 * @param gitArgs - every argument git was started with; options before `push` are skipped.
 * @returns every argument that forces: any long option starting `--force` (`--force`,
 *   `--force=…`, `--force-with-lease`, `--force-with-lease=…`, `--force-if-includes`),
 *   `--mirror`, a short cluster holding `f`, and a refspec with a `+` prefix. The only exemption is
 *   a `--force-with-lease=refs/heads/<branch>:<full sha>` on a push that also carries `--delete`.
 *   None for a command that is not a push.
 */
export function listForcedPushArguments(gitArgs: readonly string[]): readonly string[] {
  const args = findPushArguments(gitArgs) ?? [];
  const isDeleting = args.includes('--delete');
  return args.filter((arg) => {
    if (overwritingOptions.includes(arg)) {
      return true;
    }
    if (arg.startsWith('--force')) {
      return !(isDeleting && leasedDeletePattern.test(arg));
    }
    return shortForcePattern.test(arg) || arg.startsWith('+');
  });
}
