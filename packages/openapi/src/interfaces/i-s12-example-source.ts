/**
 * The provenance and expected findings of one rebuilt Stainless transforms example (F5 acceptance
 * 5), read from the fixture's `source.json`.
 */
export interface IS12ExampleSource {
  /** The archive.org capture the example was recovered from, or `null` when it was rebuilt from F5's table. */
  archiveUrl: string | null;
  /** The date the example was recovered or rebuilt. */
  retrieved: string;
  /** Where in the capture the example sits, or the F5 table row it was built from. */
  section: string;
  /** `capture` when recovered from the archive, `F5 table` when rebuilt from F5's command table. */
  source: 'capture' | 'F5 table';
  /** The code of every diagnostic the run raises, in order. */
  expectedDiagnostics: readonly string[];
}
