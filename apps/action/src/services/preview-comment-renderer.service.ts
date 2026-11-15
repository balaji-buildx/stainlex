import type { IDiagnostic } from '@stainlex/diagnostics';
import type { IReviewComment, IReviewRequestHost } from '@stainlex/repo';

import {
  installHints,
  maxListedEntries,
  previewCommentMarker,
} from '../constants/preview-comment-markdown.constant.js';
import { PreviewArtefactKind } from '../enums/preview-artefact-kind.enum.js';
import type { IPreviewArtefact } from '../interfaces/i-preview-artefact.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import type { IPreviewTarget } from '../interfaces/i-preview-target.js';
import type { CommitMessageBlockService } from './commit-message-block.service.js';

/**
 * Renders `preview-comment.json` as the one pull-request comment, and upserts it (F40, M6 task 588).
 *
 * @remarks
 * - The layout is stainlex's own (UNCONFIRMED). F40 and the preview-builds blog
 *   (https://www.stainless.com/blog/ship-api-changes-without-breaking-sdks-preview-builds-show-you-exactly-what-will-happen/,
 *   retrieved 2026-11-15) name what the comment shows (a per-target result, diagnostics, the SDK
 *   diff, breaking changes, install instructions and an editable commit message per SDK) and no byte
 *   layout.
 * - The document comes from a build of the pull request's own code, which may be a fork's, so every
 *   string in it is put in an inline code span on one line: it cannot start a block, link a mention
 *   or forge an editable block. Only the commit messages are free text, and they sit in fences
 *   `CommitMessageBlockService` makes unbreakable.
 * - Size is bounded: each list shows at most `maxListedEntries` entries and counts the rest, so the
 *   comment grows with the number of targets, not with the size of the change.
 * - The output is a pure function of the document (P3): no time, no ordering the document did not
 *   already fix.
 */
export class PreviewCommentRendererService {
  /**
   * @param commitMessageBlockService - writes the editable blocks, and is what `merge` reads back.
   */
  constructor(private readonly commitMessageBlockService: CommitMessageBlockService) {}

  /**
   * Creates the preview comment, or replaces its body in place.
   *
   * @param host - the forge's review-request host.
   * @param requestId - the pull request's identifier.
   * @param comment - the document to render.
   * @returns the comment as the host now holds it; a pull request holds exactly one, however often
   *   this runs, because the host finds it by `previewCommentMarker`.
   */
  upsert(
    host: IReviewRequestHost,
    requestId: string,
    comment: IPreviewComment,
  ): Promise<IReviewComment> {
    return host.upsertComment(requestId, previewCommentMarker, this.render(comment));
  }

  /**
   * Renders the comment's Markdown, without the marker line the host adds.
   *
   * @param comment - the document to render.
   * @returns LF-only Markdown ending in one newline.
   */
  render(comment: IPreviewComment): string {
    const sections = [
      `# stainlex preview\n\nPreview of ${this.inline(comment.headRef)} against ${this.inline(comment.base)}.`,
      this.renderTargets(comment.targets),
      this.renderDiagnostics(comment),
      this.renderSdkDiff(comment),
      this.renderBreaking(comment),
      this.renderCommitMessages(comment),
    ];
    return `${sections.join('\n\n')}\n`;
  }

  /**
   * Renders one line per target: what was packed and how to install it.
   *
   * @param targets - the target blocks.
   * @returns the section.
   */
  private renderTargets(targets: readonly IPreviewTarget[]): string {
    const lines = targets.map(
      ({ target, artefact }) => `- ${this.inline(target)}: ${this.describeArtefact(artefact)}`,
    );
    return ['## SDK targets', ...(lines.length === 0 ? ['No target was built.'] : lines)].join(
      '\n',
    );
  }

  /**
   * Describes a packed artefact, or says it could not be packed.
   *
   * @param artefact - the packaged preview, or `null`.
   * @returns the text after the target name.
   */
  private describeArtefact(artefact: IPreviewArtefact | null): string {
    if (artefact === null) {
      return 'not packed (see the action log for the reason)';
    }
    const hint = installHints[artefact.kind];
    if (artefact.kind === PreviewArtefactKind.goModuleCommit) {
      return `commit ${this.inline(artefact.commit ?? '')} on ${this.inline(artefact.branch ?? '')}; ${hint}`;
    }
    return `${artefact.files.map((file) => this.inline(file)).join(', ')}; ${hint}`;
  }

  /**
   * Renders the diagnostics the change introduced and fixed.
   *
   * @param comment - the document.
   * @returns the section.
   */
  private renderDiagnostics({ diagnostics }: IPreviewComment): string {
    return [
      '## Diagnostics',
      `Introduced: ${String(diagnostics.introduced.length)}. Fixed: ${String(diagnostics.fixed.length)}.`,
      ...this.listLimited(diagnostics.introduced.map((entry) => this.describeDiagnostic(entry))),
      ...this.listLimited(
        diagnostics.fixed.map((entry) => `fixed: ${this.describeDiagnostic(entry)}`),
      ),
    ].join('\n');
  }

  /**
   * Renders the SDK-model diff and each target's surface changes.
   *
   * @param comment - the document.
   * @returns the section.
   */
  private renderSdkDiff({ breaking }: IPreviewComment): string {
    const { modelDiff, targets } = breaking;
    const entries = [
      ...modelDiff.addedMethods.map(({ methodKey }) => `added ${this.inline(methodKey)}`),
      ...modelDiff.removedMethods.map(({ methodKey }) => `removed ${this.inline(methodKey)}`),
      ...modelDiff.changedMethods.map(
        ({ methodKey, changedFields }) =>
          `changed ${this.inline(methodKey)} (${changedFields.map((field) => this.inline(field)).join(', ')})`,
      ),
      ...modelDiff.changedDefaults.map(
        ({ subject, field }) => `changed default ${this.inline(`${subject}.${field}`)}`,
      ),
      ...targets.flatMap(({ target, changes }) =>
        changes.map(
          ({ kind, path, verdict }) =>
            `${this.inline(target)} ${kind} ${this.inline(path)}: ${verdict}`,
        ),
      ),
    ];
    return [
      '## SDK diff',
      ...(entries.length === 0 ? ['No change.'] : this.listLimited(entries)),
    ].join('\n');
  }

  /**
   * Renders the breaking changes and the acknowledged ones.
   *
   * @param comment - the document.
   * @returns the section.
   */
  private renderBreaking({ breaking }: IPreviewComment): string {
    return [
      '## Breaking changes',
      breaking.isFailing ? 'The diff fails the configured threshold.' : 'The diff passes.',
      `Acknowledged breaks: ${String(breaking.acknowledged.length)}.`,
      ...this.listLimited(breaking.diagnostics.map((entry) => this.describeDiagnostic(entry))),
    ].join('\n');
  }

  /**
   * Renders the editable commit-message blocks.
   *
   * @param comment - the document.
   * @returns the section: the one shared block, or one block per target that has a message.
   */
  private renderCommitMessages({ commitMessage, targets }: IPreviewComment): string {
    const blocks =
      commitMessage === null
        ? targets.flatMap(({ target, commitMessage: message }) =>
            message === null
              ? []
              : [
                  `${this.inline(target)}\n\n${this.commitMessageBlockService.writeBlock(target, message)}`,
                ],
          )
        : [this.commitMessageBlockService.writeBlock(null, commitMessage)];
    return [
      '## Commit message',
      'Edit a block below before merging: the merge uses the message as it stands here.',
      ...blocks,
    ].join('\n\n');
  }

  /**
   * Describes one diagnostic on one line.
   *
   * @param diagnostic - the finding.
   * @returns severity, code, message and, when it has one, the place.
   */
  private describeDiagnostic({ severity, code, message, location }: IDiagnostic): string {
    const { spec, config, surface } = location;
    const place = spec?.jsonPointer ?? config?.keyPath ?? surface?.symbol ?? null;
    const placePart = place === null ? '' : ` at ${this.inline(place)}`;
    return `${severity} ${this.inline(code)} ${this.inline(message)}${placePart}`;
  }

  /**
   * Turns entries into bullets, at most `maxListedEntries`, and counts the rest.
   *
   * @param entries - one line each.
   * @returns the bullet lines.
   */
  private listLimited(entries: readonly string[]): string[] {
    const shown = entries.slice(0, maxListedEntries).map((entry) => `- ${entry}`);
    const hidden = entries.length - shown.length;
    return hidden > 0 ? [...shown, `- ...and ${String(hidden)} more`] : shown;
  }

  /**
   * Puts untrusted text in a one-line inline code span.
   *
   * @param text - any text.
   * @returns the code span, whose delimiter is longer than any backtick run in the text.
   */
  private inline(text: string): string {
    const flat = text.replace(/\s+/g, ' ').trim();
    const longestRun = Math.max(0, ...(flat.match(/`+/g) ?? []).map((run) => run.length));
    const fence = '`'.repeat(longestRun + 1);
    const padding = flat.startsWith('`') || flat.endsWith('`') ? ' ' : '';
    return `${fence}${padding}${flat}${padding}${fence}`;
  }
}
