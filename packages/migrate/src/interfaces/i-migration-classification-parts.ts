import type {
  EditionService,
  KeyOwnershipRegistryService,
  UnhonouredKeyReportService,
} from '@stainlex/config';

/**
 * The config services the classification reuses, grouped because they travel together and the
 * service constructor would otherwise pass the parameter cap.
 */
export interface IMigrationClassificationParts {
  /** Says which feature owns a key. */
  keyOwnershipRegistryService: KeyOwnershipRegistryService;
  /** Judges whether a key is honoured, as the build's report does. */
  unhonouredKeyReportService: UnhonouredKeyReportService;
  /** Resolves the editions in force. */
  editionService: EditionService;
}
