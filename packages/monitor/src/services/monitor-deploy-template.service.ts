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
   *   when there is no name; LF.
   */
  fill(template: string, names: readonly string[], cliVersion: string): string {
    const lines = template.replaceAll('\r\n', '\n').split('\n');
    const filled: string[] = [];
    let block: string[] | null = null;
    for (const line of lines) {
      if (line.includes(deployEnvironmentRepeatBegin)) {
        block = [];
      } else if (line.includes(deployEnvironmentRepeatEnd) && block !== null) {
        for (const name of names) {
          filled.push(
            ...block.map((blockLine) => blockLine.replaceAll(deployEnvironmentNameSlot, name)),
          );
        }
        block = null;
      } else {
        (block ?? filled).push(line);
      }
    }
    return filled.join('\n').replaceAll(deployVersionSlot, cliVersion);
  }
}
