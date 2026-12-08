/**
 * The tier C pairing probe needs an `api.md` from both the baseline and the SDK the writer wrote, and one
 * of them is not there: the probe cannot run, so the fixture is neither paired nor demoted.
 */
export class ApiMdMissingException extends Error {
  /**
   * @param fixtureId - the fixture being probed.
   * @param side - whose `api.md` is missing, as the probe names the two (`stainlex` or `R0`).
   * @param path - where the file was expected.
   */
  constructor(
    readonly fixtureId: string,
    readonly side: string,
    readonly path: string,
  ) {
    super(
      `The pairing probe for ${fixtureId} found no ${side} api.md at ${path}; a tier C row is probed on both, so the writer or the pinned baseline must supply one.`,
    );
    this.name = 'ApiMdMissingException';
  }
}
