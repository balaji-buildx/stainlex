import { type IJsonObject, isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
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
   *
   * A `required` list drops the names of its `readOnly` properties (`dropReadOnlyRequirements`).
   */
  build(spec: ISpecDocument): IOutputFile {
    const document = spec.bundledDocument;
    const content = JSON.stringify(
      this.dropReadOnlyRequirements(document, document),
      (key, value: JsonValue) => (key.startsWith(stainlessExtensionPrefix) ? undefined : value),
      2,
    );
    return { path: mockSpecPath, content: `${content}\n` };
  }

  /**
   * Copies a JSON value, dropping from every `required` list the names its sibling `properties`
   * mark `readOnly`, on the property's schema, through its `$ref` or in its `allOf` entries.
   *
   * @remarks
   * OpenAPI 3.0 says a `readOnly` property that is `required` is required in responses only. Prism
   * applies such a requirement to requests as well when it sits inside a composition, so the
   * generated tests, which never send a `readOnly` property (T3), would be refused. Dropping the
   * names makes the mock follow the 3.0 reading. A name only a sibling `allOf` entry declares is
   * not looked up. Stainless's equivalent is UNCONFIRMED.
   */
  private dropReadOnlyRequirements(value: JsonValue, document: IJsonObject): JsonValue {
    if (isJsonArray(value)) {
      return value.map((entry) => this.dropReadOnlyRequirements(entry, document));
    }
    if (!isJsonObject(value)) {
      return value;
    }
    const copy = Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        this.dropReadOnlyRequirements(entry, document),
      ]),
    );
    const { required, properties } = value;
    if (!isJsonArray(required) || !isJsonObject(properties)) {
      return copy;
    }
    const kept = required.filter(
      (name) =>
        typeof name !== 'string' || !this.isReadOnly(properties[name] ?? null, document, []),
    );
    return { ...copy, required: kept };
  }

  /**
   * Tells whether a property's schema says `readOnly: true`: itself, through its `$ref` (a local
   * pointer, each followed once), or in an `allOf` entry.
   */
  private isReadOnly(
    node: JsonValue,
    document: IJsonObject,
    seenReferences: readonly string[],
  ): boolean {
    if (!isJsonObject(node)) {
      return false;
    }
    if (node.readOnly === true) {
      return true;
    }
    const reference = node.$ref;
    if (typeof reference === 'string') {
      const target = seenReferences.includes(reference) ? null : this.lookUp(reference, document);
      return this.isReadOnly(target, document, [...seenReferences, reference]);
    }
    const { allOf } = node;
    return (
      isJsonArray(allOf) && allOf.some((entry) => this.isReadOnly(entry, document, seenReferences))
    );
  }

  /** Follows a local `$ref` (`#/a/b`) through the document; `null` when it points at nothing. */
  private lookUp(reference: string, document: IJsonObject): JsonValue {
    const segments = reference.startsWith('#/') ? reference.slice('#/'.length).split('/') : [];
    let node: JsonValue = segments.length === 0 ? null : document;
    for (const segment of segments) {
      const key = segment.replaceAll('~1', '/').replaceAll('~0', '~');
      node = isJsonObject(node) ? (node[key] ?? null) : null;
    }
    return node;
  }
}
