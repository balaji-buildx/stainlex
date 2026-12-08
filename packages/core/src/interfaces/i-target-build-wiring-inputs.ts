import type { SpecPointerService } from '@stainlex/openapi';

/**
 * What the target-build wiring is given beyond the writers: the version every generated file names,
 * and the spec pointer service that the artefacts and the finding mapper locate spec nodes with.
 */
export interface ITargetBuildWiringInputs {
  /** The generator's version, named in every generated file's header. */
  generatorVersion: string;
  /** Locates a spec node from its JSON pointer. */
  specPointerService: SpecPointerService;
}
