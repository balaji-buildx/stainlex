import type { ITargetMessageModel } from './i-target-message-model.js';

/**
 * Why a resource, method, model or property is deprecated, per target (F6, F7, F8, `deprecated`).
 *
 * @remarks
 * A target writer marks what is deprecated in its own idiom with the message
 * `byTarget` gives for its target, else `defaultMessage`. `deprecated` written as a string is that
 * string for every target; written as a map, its `default` is `defaultMessage` and each other key is
 * one `byTarget` entry.
 */
export interface IDeprecationModel {
  /**
   * The message for every target `byTarget` does not list: the string form, or the map's `default`.
   * `null` when the map has no `default`, so only the targets it lists are deprecated.
   */
  defaultMessage: string | null;
  /** The per-target messages of the map form, in the config reference's language order. */
  byTarget: readonly ITargetMessageModel[];
}
