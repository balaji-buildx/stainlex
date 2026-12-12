import {
  deployEnvironmentNameSlot,
  deployEnvironmentRepeatBegin,
  deployEnvironmentRepeatEnd,
  deployVersionSlot,
} from '../constants/monitor-workflow.constant.js';

/**
 * Fills the slots of a serverless runner's deploy template (F48 M16, design §7).
 *
 * @remarks
 * Two slots exist: the stainlex version, and a block of lines repeated once per environment name. Only names are
 * ever written, never a value (design §7): each template renders a name as a parameter, a `wrangler secret put` line
 * or a `--set-secrets` mapping. The result is LF and a pure function of its inputs, so two runs write the same bytes.
 */
export class MonitorDeployTemplateService {
  /**
   * @param template - the template text.
   * @param names - the sorted environment names the checks use.
   * @param cliVersion - the stainlex CLI's own version, which pins the install line.
   * @returns the template with every version slot filled and each repeated block expanded once per name, or removed
   *   when there is no name; LF. The version is filled before the names, so a name equal to a slot is left as it is.
   * @throws Error when a repeated block has a begin marker and no end marker, or an end marker and no begin: the
   *   template is defective, which is a developer error, never the user's.
   */
  fill(template: string, names: readonly string[], cliVersion: string): string {
    const lines = template
      .replaceAll('\r\n', '\n')
      .replaceAll(deployVersionSlot, cliVersion)
      .split('\n');
    const filled: string[] = [];
    let block: string[] | null = null;
    for (const line of lines) {
      if (line.includes(deployEnvironmentRepeatBegin)) {
        block = this.requireClosedBlock(block);
      } else if (line.includes(deployEnvironmentRepeatEnd)) {
        const openBlock = this.requireOpenBlock(block);
        for (const name of names) {
          filled.push(
            ...openBlock.map((blockLine) => blockLine.replaceAll(deployEnvironmentNameSlot, name)),
          );
        }
        block = null;
      } else {
        (block ?? filled).push(line);
      }
    }
    this.requireClosedBlock(block);
    return filled.join('\n');
  }

  /** @returns a new empty block, after checking that none is still open. */
  private requireClosedBlock(block: readonly string[] | null): string[] {
    if (block !== null) {
      throw new Error(
        `The deploy template has a ${deployEnvironmentRepeatBegin} marker with no ${deployEnvironmentRepeatEnd}.`,
      );
    }
    return [];
  }

  /** @returns the open block, or throws when an end marker comes with none open. */
  private requireOpenBlock(block: readonly string[] | null): readonly string[] {
    if (block === null) {
      throw new Error(
        `The deploy template has a ${deployEnvironmentRepeatEnd} marker with no ${deployEnvironmentRepeatBegin}.`,
      );
    }
    return block;
  }
}
