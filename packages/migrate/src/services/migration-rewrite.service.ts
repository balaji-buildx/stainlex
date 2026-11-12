import type { YamlEditService } from '@stainlex/source-positions';

import {
  schemaCommentPattern,
  stainlexSchemaReference,
  stainlessSchemaReferenceTails,
} from '../constants/schema-comment.constant.js';
import { MigrationRewriteKind } from '../enums/migration-rewrite-kind.enum.js';
import type { IMigrationRewrite } from '../interfaces/i-migration-rewrite.js';

const nodeTargetPath: readonly string[] = ['targets', 'node'];
const typescriptTargetPath: readonly string[] = ['targets', 'typescript'];

/**
 * Applies `stainlex migrate --write`'s two opt-in rewrites to a config's text (F46, compatibility
 * mode §2 and §5).
 *
 * @remarks
 * - Each rewrite applies only to the exact case it names, so a config that needs neither comes back
 *   as the same text and costs no write.
 * - The rename goes through `YamlEditService`, which keeps comments, key order and the key's place;
 *   it is not a `ConfigFixPatchService` patch, because a fix patch can write only `{}` and cannot
 *   move a value. Its remarks name the formatting the YAML printer normalises.
 */
export class MigrationRewriteService {
  /**
   * @param yamlEditService - edits the config's keys through the parser's document model.
   */
  constructor(private readonly yamlEditService: YamlEditService) {}

  /**
   * Rewrites the config text.
   *
   * @param text - the config's text, with LF line endings.
   * @returns the rewritten text and which rewrites applied.
   * @remarks
   * - `targets.node` becomes `targets.typescript` only when `targets.typescript` is absent (both set
   *   is a Fatal that stainlex cannot resolve) and loses its `edition`, as the loader does when it
   *   reads the rename: `node.2025-10-08` is no `typescript` edition.
   * - The comment is rewritten only on the first line and only when it names one of the two Stainless
   *   schema URLs; any other schema reference is the user's choice and stays.
   */
  rewrite(text: string): IMigrationRewrite {
    const applied: MigrationRewriteKind[] = [];
    const renamed = this.renameNodeTarget(text);
    if (renamed !== null) {
      applied.push(MigrationRewriteKind.nodeTarget);
    }
    const commented = this.rewriteSchemaComment(renamed ?? text);
    if (commented !== null) {
      applied.push(MigrationRewriteKind.schemaComment);
    }
    return { text: commented ?? renamed ?? text, applied };
  }

  /** Renames `targets.node`; `null` when it is absent or `targets.typescript` is set too. */
  private renameNodeTarget(text: string): string | null {
    const isRenameable =
      this.yamlEditService.hasIn(text, nodeTargetPath) &&
      !this.yamlEditService.hasIn(text, typescriptTargetPath);
    if (!isRenameable) {
      return null;
    }
    const withoutEdition = this.yamlEditService.removeIn(text, [...nodeTargetPath, 'edition']);
    return this.yamlEditService.renameKey(withoutEdition, nodeTargetPath, 'typescript');
  }

  /** Repoints the first-line schema comment; `null` when it is absent or not a Stainless URL. */
  private rewriteSchemaComment(text: string): string | null {
    const [firstLine = '', ...rest] = text.split('\n');
    const comment = schemaCommentPattern.exec(firstLine);
    const reference = comment?.[2] ?? '';
    if (!stainlessSchemaReferenceTails.some((tail) => reference.includes(tail))) {
      return null;
    }
    return [`${comment?.[1] ?? ''}${stainlexSchemaReference}`, ...rest].join('\n');
  }
}
