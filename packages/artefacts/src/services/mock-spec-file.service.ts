import type { ISpecDocument } from '@stainlex/openapi';
import type { YamlSourceService } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';

/** Where the mock's spec sits in an SDK repository, and where `scripts/mock` looks for it. */
const mockSpecPath = 'scripts/mock-spec.json';

/**
 * Writes `scripts/mock-spec.json`, the copy of the OpenAPI spec the SDK's mock server serves, so CI
 * can run the endpoint tests from a fresh clone without fetching anything (F35, P8).
 *
 * @remarks
 * Written from the spec's raw bytes, not from the typed `ISpecDocument.document`: that document is a
 * normalised subset, and the mock must see the spec as written. Prism reads JSON and YAML alike, but
 * one fixed format keeps the output the same whatever the user's spec file was (P3), and JSON is
 * the format Stainless's own bundled spec used.
 */
export class MockSpecFileService {
  /**
   * @param yamlSourceService - parses the spec's bytes, YAML or JSON, into plain data.
   */
  constructor(private readonly yamlSourceService: YamlSourceService) {}

  /**
   * Builds the bundled spec file.
   *
   * @param spec - the loaded spec, whose raw bytes are converted.
   * @returns the file, two-space indented with LF endings and a final newline.
   * @remarks
   * Key order is the spec's own, except that JavaScript lists integer-like keys such as response
   * codes first; JSON objects are unordered, so no reader depends on it, and it is the same on
   * every run.
   */
  build(spec: ISpecDocument): IOutputFile {
    const { data } = this.yamlSourceService.parse(spec.path, spec.rawBytes);
    return { path: mockSpecPath, content: `${JSON.stringify(data, null, 2)}\n` };
  }
}
