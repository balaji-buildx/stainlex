import { isMap, isScalar, parseDocument } from 'yaml';

import {
  deployEnvironmentNameSlot,
  deployEnvironmentParameterIdSlot,
  deployEnvironmentRepeatBegin,
  deployEnvironmentRepeatEnd,
  deployReservedNamePrefix,
  deployVersionSlot,
} from '../constants/monitor-workflow.constant.js';

/**
 * Fills the slots of a serverless runner's deploy template (F48 M16, design §7).
 *
 * @remarks
 * Three slots exist: the stainlex version, and, inside a block of lines repeated once per environment name, the
 * name and its CloudFormation-safe id (the name with every character but letters and digits removed). Only names
 * are ever written, never a value (design §7): each template renders a name as a parameter, a `wrangler secret put`
 * line or a `--set-secrets` mapping. The result is LF and a pure function of its inputs, so two runs write the same
 * bytes.
 */
export class MonitorDeployTemplateService {
  /**
   * @param template - the template text.
   * @param names - the sorted environment names the checks use.
   * @param cliVersion - the stainlex CLI's own version, which pins the install line.
   * @returns the template with every version slot filled and each repeated block expanded once per name, or removed
   *   when there is no name; LF. The version is filled before the names, and a line's id slot before its name slot,
   *   so a name equal to a slot is left as it is.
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
          filled.push(...openBlock.map((blockLine) => this.fillName(blockLine, name)));
        }
        block = null;
      } else {
        (block ?? filled).push(line);
      }
    }
    this.requireClosedBlock(block);
    return filled.join('\n');
  }

  /**
   * Finds the environment names that cannot each become a distinct parameter id in a template that uses the id slot.
   *
   * @param template - the template text; its `Parameters` and `Resources` keys are the ids already taken.
   * @param names - the environment names the checks use.
   * @returns one group per id that two or more names share (such as `['AB', 'A_B']`), is empty (a name of only
   *   underscores) or is already a logical id of the template (such as `ScheduleState`); empty when the template has
   *   no id slot or every name has an id of its own.
   */
  findParameterIdCollisions(template: string, names: readonly string[]): string[][] {
    if (!template.includes(deployEnvironmentParameterIdSlot)) {
      return [];
    }
    const takenIds = this.listFixedLogicalIds(template);
    const namesById = new Map<string, string[]>();
    for (const name of names) {
      const id = this.toParameterId(name);
      namesById.set(id, [...(namesById.get(id) ?? []), name]);
    }
    return [...namesById.entries()]
      .filter(([id, group]) => group.length > 1 || id === '' || takenIds.has(id))
      .map(([, group]) => group);
  }

  /**
   * @param names - the environment names the checks use.
   * @returns the names that start with the reserved deploy prefix, one group each, since a deploy script's own
   *   variables and tokens carry that prefix and a name beginning with it could read or replace one of them.
   */
  findReservedNames(names: readonly string[]): string[][] {
    return names.filter((name) => name.startsWith(deployReservedNamePrefix)).map((name) => [name]);
  }

  /** @returns the logical ids the template names itself: its parameters and resources, bar the repeated id slot. */
  private listFixedLogicalIds(template: string): ReadonlySet<string> {
    const document = parseDocument(template);
    const ids = ['Parameters', 'Resources'].flatMap((section) => {
      const node = document.get(section);
      return isMap(node)
        ? node.items.map((pair) => (isScalar(pair.key) ? String(pair.key.value) : ''))
        : [];
    });
    return new Set(ids.filter((id) => id !== deployEnvironmentParameterIdSlot));
  }

  /**
   * @returns the line with the id slot filled by the name's parameter id, then the name slot by the name. The id
   *   is only letters and digits, so no slot text is left for the second fill to find; the name goes in last, so a
   *   name that holds slot text is written as it is.
   */
  private fillName(line: string, name: string): string {
    return line
      .replaceAll(deployEnvironmentParameterIdSlot, this.toParameterId(name))
      .replaceAll(deployEnvironmentNameSlot, name);
  }

  /** @returns the name with every character other than a letter or a digit removed. */
  private toParameterId(name: string): string {
    return name.replaceAll(/[^A-Za-z0-9]/gu, '');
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
