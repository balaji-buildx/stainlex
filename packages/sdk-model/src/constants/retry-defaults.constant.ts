import type { IRetryPolicyModel } from '../interfaces/i-retry-policy-model.js';

/**
 * The generator's default retry policy: 2 retries, 0.5 s initial delay, 8 s maximum delay (F12).
 *
 * @remarks
 * Stainless's documented defaults (F12, "Stainless behaviour honoured", source S2). Each key of
 * `client_settings.default_retries` replaces its own value, and a key left out keeps this one (M2a
 * task 28).
 */
export const retryDefaults: IRetryPolicyModel = {
  maxRetries: 2,
  initialDelayMs: 500,
  maxDelayMs: 8000,
};

/**
 * The generator's default timeout of one attempt: 60 s (F12).
 *
 * @remarks
 * `client_settings.default_timeout` replaces it, unless the value is a `Config/InvalidDuration`
 * (M2a task 28).
 */
export const timeoutDefaultMs = 60000;

/**
 * The milliseconds in one second: the config writes retry delays in seconds and durations may count
 * seconds, while the SDK model holds milliseconds (F12, M2a task 28).
 */
export const millisecondsPerSecond = 1000;
