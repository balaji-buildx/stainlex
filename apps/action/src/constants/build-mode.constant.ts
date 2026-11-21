/**
 * The variable GitHub sets to the path of the JSON file holding the event payload that started the
 * run (GitHub's default environment variables; not a pinned read, so UNCONFIRMED).
 */
export const eventPathVariable = 'GITHUB_EVENT_PATH';

/**
 * The prefix of the `concurrency` group name the generated workflows use, one group per SDK
 * repository: `<prefix>/<owner>/<repo>`. A stainlex choice, UNCONFIRMED; two runs for the same SDK
 * repository queue instead of racing for the same `generated` and integrated branches (M6 design
 * §3.2.4, "Concurrent runs").
 */
export const sdkRepoConcurrencyGroupPrefix = 'stainlex-sdk-repo';

/**
 * The inputs build mode uses beyond `sharedModeInputs`; every other honoured input that is set
 * raises `Action/InputNotUsed` (L1, P1). `github_token` opens the conflict review's pull request
 * (task 586-F); the push itself uses the checkout's own git credentials.
 */
export const buildModeInputs: readonly string[] = ['config_path', 'oas_path', 'github_token'];
