import { PreviewArtefactKind } from '../enums/preview-artefact-kind.enum.js';

/**
 * How to install each kind of preview artefact, once downloaded from the workflow run's artefacts.
 * The wording is stainlex's own (UNCONFIRMED); the commands are the package managers' own.
 */
export const installHints: Readonly<Record<PreviewArtefactKind, string>> = {
  [PreviewArtefactKind.npmTarball]: 'install with `npm install <file>`',
  [PreviewArtefactKind.pythonDistribution]: 'install the wheel with `pip install <file>`',
  [PreviewArtefactKind.goModuleCommit]: 'fetch with `go get <module>@<commit>`',
};

/**
 * The marker that names the preview comment across runs: `IReviewRequestHost.upsertComment` finds
 * the one comment by it and replaces its body in place, so a pull request holds one preview comment
 * however often the action runs (F40: "updated in place on every push").
 */
export const previewCommentMarker = 'stainlex:preview';

/**
 * The text after `<!-- ` that opens an editable commit-message block. The whole line is
 * `<!-- stainlex:commit-message -->` for the one message every SDK shares and
 * `<!-- stainlex:commit-message target=<encoded target> -->` for one SDK's message; the fenced
 * `text` block on the next line holds the message.
 *
 * @remarks
 * The comment format is stainlex's own (UNCONFIRMED). It follows what the preview-builds blog
 * (https://www.stainless.com/blog/ship-api-changes-without-breaking-sdks-preview-builds-show-you-exactly-what-will-happen/,
 * retrieved 2026-11-15) says a Stainless preview comment does, a commit message per SDK that the
 * reader edits in the comment; the blog gives no byte layout, so the marker line and fence are this
 * project's choice.
 */
export const commitMessageBlockMarker = 'stainlex:commit-message';

/** The fewest backticks in a fence; a message that contains a longer run is fenced with one more. */
export const minimumFenceLength = 3;

/** The fence's info string, so GitHub renders the message verbatim and offers a copy button. */
export const commitMessageFenceInfo = 'text';

/** The most entries a comment lists under one heading before it says how many more there are. */
export const maxListedEntries = 25;
