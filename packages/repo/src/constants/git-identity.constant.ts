/**
 * The author and committer every git command runs as (unconfirmed name and values).
 *
 * @remarks
 * Set on every call, read-only ones included, so no command depends on the user's or the CI
 * machine's `user.name` and `user.email`: an isolated environment drops the home directory a global
 * identity is read from, and a commit that a later task makes must be the same on every machine.
 * Environment variables, not `-c user.name`, because git reads them before any config file.
 */
export const gitIdentityEnvironment: Readonly<Record<string, string>> = {
  GIT_AUTHOR_NAME: 'stainlex',
  GIT_AUTHOR_EMAIL: 'stainlex@stainlex.invalid',
  GIT_COMMITTER_NAME: 'stainlex',
  GIT_COMMITTER_EMAIL: 'stainlex@stainlex.invalid',
};
