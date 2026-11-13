/**
 * The GitHub Actions a generated workflow uses, declared once for every workflow writer.
 *
 * @remarks
 * Two observations give two forms, and each workflow follows its own:
 * - **Observed tags.** The breaking-change workflow carries the floating tags its observed files
 *   carry (task 531, `breaking-change-observed-v1`, section 2); those files hold no SHA.
 * - **Pinned SHAs.** The publish workflows pin each action by the commit its observed tag resolved
 *   to on 2026-11-11 (task 551, `release-workflow-observed-v1`, §6). The tag follows as a comment.
 *
 * The SDK's own `ci.yml` (F34) keeps its `@v4` tags in `sdk-repository-files.constant.ts`.
 */

/**
 * `actions/checkout` at tag `v6`, as the breaking-change workflow is observed
 * (`an-py .github/workflows/detect-breaking-changes.yml:18@40155da`, `an-go ...:18@80df704`).
 * UNCONFIRMED for TypeScript: `an-ts` carries `@v6` only from a release squash, and its
 * bot-authored origin has `@v4` (task 531, section 1).
 */
export const observedCheckoutActionReference = 'actions/checkout@v6';

/**
 * `actions/setup-node` at tag `v3`, as the TypeScript breaking-change job is observed
 * (`an-ts .github/workflows/detect-breaking-changes.yml:24@4368602`, task 531).
 */
export const observedSetupNodeActionReference = 'actions/setup-node@v3';

/**
 * `actions/checkout`, pinned by the commit tag `v6` resolved to on 2026-11-11 (release workflow
 * observed, §6). The tag is itself UNCONFIRMED as Stainless-origin (§1: it arrived in release
 * squashes; the bot-authored earlier shape is `@v4`).
 */
export const pinnedCheckoutActionReference =
  'actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6';

/**
 * `actions/setup-node`, pinned by the commit tag `v3` resolved to on 2026-11-11 (release workflow
 * observed, §6): the tag of the bot-only `is-ts` and `hy-ts` publish workflows.
 */
export const pinnedSetupNodeActionReference =
  'actions/setup-node@3235b876344d2a9aa001b8d1453c930bba69e610 # v3';

/**
 * `astral-sh/setup-uv`, pinned by the commit tag `v5` resolved to on 2026-11-11 (release workflow
 * observed, §6): the tag of the bot-only `an-py publish-pypi.yml:17-19@40155da`, which passes
 * `version: '0.9.13'` (`pypiPublishUvVersion` in `release`).
 */
export const pinnedSetupUvActionReference =
  'astral-sh/setup-uv@d4b2f3b6ecc6e67c4457f6d3e41ec42d3d0fcb86 # v5';
