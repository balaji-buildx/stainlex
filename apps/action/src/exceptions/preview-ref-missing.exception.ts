import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `preview` cannot tell which revisions to compare: no base revision from
 * `base_revision`, `base_branch` or `GITHUB_BASE_REF`, or no head branch from `GITHUB_HEAD_REF`.
 *
 * @remarks
 * Exit `2`, invalid usage: GitHub sets both variables only on `pull_request` and
 * `pull_request_target` events (GitHub's default environment variables reference; not a pinned read,
 * so UNCONFIRMED), so the mode ran on another event or without the inputs. Nothing is guessed.
 */
export class PreviewRefMissingException extends DomainException {
  readonly code = 'previewRefMissing';

  readonly exitCode = 2;

  /**
   * @param missing - what is missing, such as `a base revision`.
   * @param sources - where it is read from, in order.
   */
  constructor(
    readonly missing: string,
    readonly sources: readonly string[],
  ) {
    super(
      `The preview mode needs ${missing}: set ${sources.join(' or ')}, or run it on a pull_request event.`,
    );
  }
}
