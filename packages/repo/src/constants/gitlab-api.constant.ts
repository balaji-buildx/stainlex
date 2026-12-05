/**
 * The base URL of GitLab.com's REST API, version 4. A self-managed instance sets its own base URL.
 *
 * Source: https://docs.gitlab.com/api/rest/authentication/ (retrieved 2026-11-14).
 */
export const gitlabApiBaseUrl = 'https://gitlab.com/api/v4';

/** The variable the token falls back to when the CI input is empty. */
export const gitlabTokenEnvironmentVariable = 'GITLAB_TOKEN';

/**
 * How many notes one page of a note listing holds; `100` is the most GitLab allows.
 *
 * Source: https://docs.gitlab.com/api/rest/ (retrieved 2026-11-14), `per_page` "default: 20, max: 100".
 */
export const gitlabNotesPageSize = 100;

/**
 * How many merge requests one listing reads; `100` is the most GitLab allows. Newest first, so a
 * branch's open request is among them.
 *
 * Source: https://docs.gitlab.com/api/rest/ (retrieved 2026-11-14), `per_page` "default: 20, max: 100".
 */
export const gitlabMergeRequestsPageSize = 100;

/**
 * How many tree entries one page of the repository tree holds. The page states no maximum for
 * `per_page`, so this stays at `100`, the most the same documentation allows elsewhere.
 *
 * Source: https://docs.gitlab.com/api/repositories/ (retrieved 2026-12-05), "List repository tree".
 */
export const gitlabTreePageSize = 100;
