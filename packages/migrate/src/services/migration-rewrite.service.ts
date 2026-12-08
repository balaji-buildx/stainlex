import type { YamlEditService } from '@stainlex/source-positions';

import { MigrationRewriteKind } from '../enums/migration-rewrite-kind.enum.js';
import type { IMigrationRewrite } from '../interfaces/i-migration-rewrite.js';

const nodeTargetPath: readonly string[] = ['targets', 'node'];
const nodeEditionPath: readonly string[] = [...nodeTargetPath, 'edition'];
const typescriptTargetPath: readonly string[] = ['targets', 'typescript'];

/**
 * Applies `stainlex migrate --write`'s opt-in rewrite to a config's text (F46, compatibility mode
 * §5): `targets.node` becomes `targets.typescript`.
 *
 * @remarks
 * - The rewrite applies only to the exact case it names, so a config that does not need it comes back
 *   as the same text and costs no write.
 * - The `$schema` comment rewrite (compatibility mode §2) is deferred until stainlex's schema
 *   location is decided; the comment is never touched.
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
   * @returns the rewritten text, which rewrites applied and the edition the rename dropped.
   * @remarks
   * `targets.node` becomes `targets.typescript` only when `targets.typescript` is absent (both set
   * is a Fatal that stainlex cannot resolve) and loses its `edition`, as the loader does when it
   * reads the rename: `node.2025-10-08` is no `typescript` edition.
   */
  rewrite(text: string): IMigrationRewrite {
    const isRenameable =
      this.yamlEditService.hasIn(text, nodeTargetPath) &&
      !this.yamlEditService.hasIn(text, typescriptTargetPath);
    if (!isRenameable) {
      return { text, applied: [], droppedEdition: null };
    }
    const droppedEdition = this.yamlEditService.readStringIn(text, nodeEditionPath);
    const withoutEdition = this.yamlEditService.removeIn(text, nodeEditionPath);
    return {
      text: this.yamlEditService.renameKey(withoutEdition, nodeTargetPath, 'typescript'),
      applied: [MigrationRewriteKind.nodeTarget],
      droppedEdition,
    };
  }
}
