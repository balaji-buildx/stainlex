import { type ILanguageProfile, ReadmeSectionKind } from '@stainlex/writer-kit';

import type {
  IReadmeSectionSource,
  ReadmeSectionBuilder,
  ReadmeSectionBuilders,
} from '../interfaces/i-readme-section-builders.js';
import type { ReadmeSectionService } from './readme-section.service.js';

/**
 * Writes the sections of a README whose text the target's language profile owns
 * (`ILanguageProfile.renderReadmeSection`), so the artefacts package holds no text of that
 * language (F34, F23).
 *
 * @remarks
 * The attribution line is the one section every language shares, so it is `ReadmeSectionService`'s.
 */
export class ProfileReadmeSectionService implements IReadmeSectionSource {
  /**
   * @param languageProfile - the target's profile, which writes the sections.
   * @param readmeSectionService - writes the attribution line.
   */
  constructor(
    private readonly languageProfile: ILanguageProfile,
    private readonly readmeSectionService: ReadmeSectionService,
  ) {}

  /** {@inheritDoc IReadmeSectionSource.listBuilders} */
  listBuilders(): ReadmeSectionBuilders {
    return Object.values(ReadmeSectionKind).reduce<ReadmeSectionBuilders>(
      (listed, kind) => ({ ...listed, [kind]: this.toBuilder(kind) }),
      {},
    );
  }

  /**
   * Builds the builder of one kind of section.
   *
   * @param kind - the kind.
   * @returns the attribution builder, or one that asks the profile.
   */
  private toBuilder(kind: ReadmeSectionKind): ReadmeSectionBuilder {
    if (kind === ReadmeSectionKind.attribution) {
      return (context) => this.readmeSectionService.buildAttribution(context);
    }
    return ({ model }) => this.languageProfile.renderReadmeSection?.(kind, model) ?? null;
  }
}
