import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when an editable commit-message block in the preview comment cannot be read: its marker
 * line is not followed by an opening fence, the fence never closes, the target is not valid
 * percent-encoding, or the block repeats the target of one before it.
 *
 * @remarks
 * Exit `2`, invalid usage: a person edited the comment into a shape the `merge` mode cannot trust,
 * so nothing is guessed and no commit is made from it (P1).
 */
export class PreviewCommentBlockMalformedException extends DomainException {
  readonly code = 'previewCommentBlockMalformed';

  readonly exitCode = 2;

  /**
   * @param line - the 1-based line of the block's marker in the comment.
   * @param reason - what is wrong with the block.
   */
  constructor(
    readonly line: number,
    readonly reason: string,
  ) {
    super(`The commit-message block at line ${String(line)} of the preview comment ${reason}.`);
  }
}
