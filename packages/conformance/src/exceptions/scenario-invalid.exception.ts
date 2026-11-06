import { DomainException } from '@stainlex/diagnostics';
import type { ISourcePosition } from '@stainlex/source-positions';

/**
 * Raised when a scenario file cannot be loaded: it sits in the wrong place, is not well-formed YAML,
 * breaks the scenario schema, or contradicts itself or another scenario.
 *
 * @remarks
 * Exit `2`, invalid usage: the scenario is the author's input, and a run cannot start with one that
 * says nothing definite. The message is `<path>:<line>:<column>: <reason>`, with the path relative to
 * the repository and `/`-separated, so it already names no absolute path.
 */
export class ScenarioInvalidException extends DomainException {
  readonly code = 'scenarioInvalid';

  readonly exitCode = 2;

  /**
   * @param position - where the fault starts; its `file` is the repository-relative path.
   * @param reason - what is wrong, in one line.
   */
  constructor(
    readonly position: ISourcePosition,
    readonly reason: string,
  ) {
    super(`${position.file}:${position.line}:${position.column}: ${reason}`);
  }
}
