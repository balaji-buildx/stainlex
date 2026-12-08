import type { IRefusalCheck } from './i-refusal-check.js';

/**
 * One check of the client-wide settings the writer does not write.
 */
export interface IClientSettingRefusalCheck extends IRefusalCheck {
  /** The config key the finding is located at. */
  configKeyPath: string;
}
