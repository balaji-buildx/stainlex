import type { IAmbiguousKeyPlacement } from '../interfaces/i-ambiguous-key-placement.js';

/**
 * The edition opt-out keys read at a second placement, each with `Migration/AmbiguousPlacement`
 * (Note).
 *
 * @remarks
 * `prefer_title_over_refnames` is top level (S10), but earlier Stainless pages never said which
 * section held it, so a customer may have written it under `settings`. Ignoring that would silently
 * rename union variants (P2), so it is read there too, and the top-level value wins when both are
 * set (F7; key mapping, config keys).
 */
export const ambiguousKeyPlacements: readonly IAmbiguousKeyPlacement[] = [
  {
    keyPath: 'prefer_title_over_refnames',
    alternativeKeyPath: 'settings.prefer_title_over_refnames',
  },
];
