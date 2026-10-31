import type { JsonValue } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';
import type { IOutputFile } from '@stainlex/writer-kit';

/** Every Stainless extension starts with this; the mock has no use for one. */
const stainlessExtensionPrefix = 'x-stainless-';

/** Where the mock's spec sits in an SDK repository, and where `scripts/mock` looks for it. */
const mockSpecPath = 'scripts/mock-spec.json';

/**
 * Writes `scripts/mock-spec.json`, the copy of the OpenAPI spec the SDK's mock server serves, so CI
 * can run the endpoint tests from a fresh clone without fetching anything (F35, P8).
 *
 * @remarks
 * Written from the spec's bundled document, not from the typed `ISpecDocument.document`: that
 * document is a normalised subset (a 3.1 `type: [T, "null"]` has become `nullable`), and the mock
 * must see the spec as written. Bundled, because the mock gets one file even when the spec is split
 * across several. Prism reads JSON and YAML alike, but one fixed format keeps the output the same
 * whatever the user's spec file was (P3), and JSON is the format Stainless's own bundled spec used.
 */
export class MockSpecFileService {
  /**
   * Builds the bundled spec file.
   *
   * @param spec - the loaded spec, whose bundled document is written.
   * @returns the file, two-space indented with LF endings and a final newline.
   * @remarks
   * Every `x-stainless-*` key is dropped (F8): they steer the generator, not the mock, and a
   * mock spec should not advertise SDK decisions. `x-enum-descriptions` is not Stainless-prefixed
   * and stays. A property or schema that is itself named `x-stainless-…` is dropped too, a rare
   * clash the mock does not need.
   *
   * Key order is the spec's own, except that JavaScript lists integer-like keys such as response
   * codes first; JSON objects are unordered, so no reader depends on it, and it is the same on
   * every run.
   */
  build(spec: ISpecDocument): IOutputFile {
    const content = JSON.stringify(
      spec.bundledDocument,
      (key, value: JsonValue) => (key.startsWith(stainlessExtensionPrefix) ? undefined : value),
      2,
    );
    return { path: mockSpecPath, content: `${content}\n` };
  }
}
