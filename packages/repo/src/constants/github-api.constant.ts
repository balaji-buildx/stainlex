/** The base URL of GitHub's REST API. */
export const githubApiBaseUrl = 'https://api.github.com';

/** The base URL release assets are uploaded to (operation `repos/upload-release-asset`). */
export const githubUploadBaseUrl = 'https://uploads.github.com';

/** The variable the token falls back to when the action input is empty. */
export const githubTokenEnvironmentVariable = 'GITHUB_TOKEN';

/** How many comments one page of a comment listing holds; `100` is the most GitHub allows. */
export const githubCommentsPageSize = 100;

/** How many pull requests one listing reads, the most GitHub allows; the first page is enough to tell whether a branch ever had one. */
export const githubPullsPageSize = 100;
