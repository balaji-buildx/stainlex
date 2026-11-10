/**
 * A YAML mapping with no keys (`{}`), the only value a fix patch writes today.
 *
 * @remarks
 * Narrow on purpose: no fix built so far writes anything else, and the `--format json` result
 * schema states the value exactly. Widening it is a schema decision for the first fix that needs it.
 */
export type IEmptyMapping = Readonly<Record<string, never>>;
