/**
 * The one lease stainlex may send: a compare-and-swap on one branch at a full commit id, used only to
 * delete a conflict review branch (F37, ON-48).
 */
const leasedDeletePattern = /^--force-with-lease=refs\/heads\/[^:]+:[0-9a-f]{40}$/u;

/** A short-option cluster that holds `-f`, such as `-f`, `-fu` or `-uf`. */
const shortForcePattern = /^-[A-Za-z]*f[A-Za-z]*$/u;

/**
 * Lists the arguments of one `git push` that would force it (F37 acceptance 5: never force-push).
 *
 * @param args - the push's arguments, from `push` on.
 * @returns every argument that forces: any long option starting `--force` (`--force`,
 *   `--force=…`, `--force-with-lease`, `--force-with-lease=…`, `--force-if-includes`), a short
 *   cluster holding `f`, and a refspec with a `+` prefix. The only exemption is a
 *   `--force-with-lease=refs/heads/<branch>:<full sha>` on a push that also carries `--delete`.
 */
export function listForcedPushArguments(args: readonly string[]): readonly string[] {
  const isDeleting = args.includes('--delete');
  return args.filter((arg) => {
    if (arg.startsWith('--force')) {
      return !(isDeleting && leasedDeletePattern.test(arg));
    }
    return shortForcePattern.test(arg) || arg.startsWith('+');
  });
}
