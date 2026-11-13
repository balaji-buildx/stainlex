/**
 * `actions/checkout`, pinned by the commit its observed tag `v6` resolved to on 2026-11-11 (release
 * workflow observed, §6). The observed files name the floating tag only, so the tag follows the SHA
 * as a comment.
 *
 * @remarks
 * `actions/checkout@v6` is itself UNCONFIRMED as Stainless-origin (§1: it arrived in release
 * squashes; the bot-authored earlier shape is `@v4`).
 */
export const checkoutActionReference =
  'actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6';

/**
 * `actions/setup-node`, pinned by the commit its tag `v3` resolved to on 2026-11-11 (release
 * workflow observed, §6): the tag of the bot-only `is-ts` and `hy-ts` publish workflows.
 */
export const setupNodeActionReference =
  'actions/setup-node@3235b876344d2a9aa001b8d1453c930bba69e610 # v3';
