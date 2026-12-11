/** The directory of the check files when `--dir` is not given (F48, design §3.4). */
export const monitorDefaultCheckDirectory = 'monitors';

/** The state file when `--state` is not given (F48, appendix C.1). */
export const monitorDefaultStatePath = '.stainlex/monitor-state.json';

/** The directory `monitor generate` writes to when `--out` is not given (F48, design §3.4). */
export const monitorDefaultGenerateDirectory = 'monitors/generated';

/** The directory `monitor import runscope` writes to when `--out` is not given (F48, design §3.4). */
export const monitorDefaultImportDirectory = 'monitors';

/** The variable that holds the Runscope token when `--token-env` is not given (F48, appendix F.1). */
export const monitorDefaultTokenVariable = 'RUNSCOPE_ACCESS_TOKEN';

/** The Runscope API's base URL when `--api-url` is not given; inferred, see raw 10 (F48). */
export const monitorDefaultRunscopeApiUrl = 'https://api.runscope.com';
