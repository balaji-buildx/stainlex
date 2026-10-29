import type { IRetryPolicyModel } from '../interfaces/i-retry-policy-model.js';

/**
 * The generator's default retry policy: 2 retries, 0.5 s initial delay, 8 s maximum delay (F12).
 *
 * @remarks
 * Stainless's documented defaults (F12, "Stainless behaviour honoured", source S2). M0 does not
 * honour `client_settings.default_retries`, which the unhonoured-key report flags, so every SDK
 * model gets these values.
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
 * M0 does not honour `client_settings.default_timeout`, which the unhonoured-key report flags.
 */
export const timeoutDefaultMs = 60000;
