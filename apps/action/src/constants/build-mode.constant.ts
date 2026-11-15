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
 * raises `Action/InputNotUsed` (L1, P1).
 */
export const buildModeInputs: readonly string[] = ['config_path', 'oas_path'];

/**
 * Why build mode does not use an input, where the generic Note would mislead: `--push` runs git,
 * which uses the checkout's own credentials, and the token is never written into git config.
 */
export const buildModeUnusedInputReasons: ReadonlyMap<string, string> = new Map([
  [
    'github_token',
    "`github_token` is not used by build mode: the push uses the checkout's own git credentials.",
  ],
]);
