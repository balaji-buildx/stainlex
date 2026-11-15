// The GitHub environment variables read by the modes that talk to the forge (`sync`, `merge`).

/** The variable GitHub sets to the `owner/repository` that runs the workflow. UNCONFIRMED: not a pinned read. */
export const repositoryVariable = 'GITHUB_REPOSITORY';

/** The variable GitHub sets to the REST API's base URL. UNCONFIRMED: not a pinned read. */
export const apiUrlVariable = 'GITHUB_API_URL';

/** The variable GitHub sets to the workflow's token when a step passes it. UNCONFIRMED: not a pinned read. */
export const tokenVariable = 'GITHUB_TOKEN';
