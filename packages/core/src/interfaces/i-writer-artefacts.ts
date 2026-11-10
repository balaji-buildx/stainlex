import type { IArtefactsModule } from '@stainlex/artefacts';
import type { ITargetWriter } from '@stainlex/writer-kit';

/**
 * A registered writer and the artefacts built from its language profile, which write the files
 * beside that writer's source (README, `api.md`, `.stats.yml`, ...).
 */
export interface IWriterArtefacts {
  /** The target's registered writer. */
  writer: ITargetWriter;
  /** The artefacts services built from `writer.languageProfile`. */
  artefactsModule: IArtefactsModule;
}
