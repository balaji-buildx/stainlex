import type { ITargetQueryDefaultModel } from '../interfaces/i-target-query-default-model.js';

/**
 * The query formats a target uses when `query_settings` does not set them, in target order.
 *
 * @remarks
 * Empty for now, deliberately: Python's repeat and brackets belong to task 307, and Go is
 * config-driven with no default, so no Stainless default is invented here. Task 307 fills the
 * Python entry once its evidence is settled.
 */
export const targetQueryDefaults: readonly ITargetQueryDefaultModel[] = [];
