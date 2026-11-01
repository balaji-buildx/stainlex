/**
 * One generated file path and what writes it, so two writers of one path are refused before either
 * file replaces the other.
 */
export interface IFilePathClaim {
  /** The POSIX path, for example `src/resources/accounts/index.ts`. */
  path: string;
  /** What writes it, as a subject: `resource accounts.cards`, `the resource index`. */
  owner: string;
}
