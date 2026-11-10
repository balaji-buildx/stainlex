import { type Document, parseDocument } from 'yaml';

/**
 * Edits one key of a YAML document through the parser's document model, so comments, key order and
 * flow or block style survive everywhere the edit does not touch.
 *
 * @remarks
 * - Format-neutral like `YamlSourceService`: callers address keys by plain segments (one string per
 *   mapping key or sequence index, from the root) and attach their own path syntax.
 * - The document is printed back by the parser, not spliced, so text the parser normalises is
 *   rewritten even away from the edit: a flow mapping written over several lines is joined onto one,
 *   a flow sequence gains inner spaces (`[ a ]`) and some blank lines between sections are dropped.
 *   Comments, keys and values are never lost, and a file already in the printed form round-trips
 *   byte for byte. Output is LF, like everything stainlex writes (P3).
 * - `uniqueKeys: false`, as in `YamlSourceService`, so a file with a repeated key can still be edited.
 */
export class YamlEditService {
  /**
   * Writes a value at a key, adding the key, after its siblings, when it is absent.
   *
   * @param text - the YAML document.
   * @param segments - the key, from the root.
   * @param value - plain data to write; a mapping is written in flow style when empty (`{}`).
   * @returns the edited document. Setting a key to the value it already holds returns `text`
   *   unchanged in content.
   */
  setIn<TValue>(text: string, segments: readonly string[], value: TValue): string {
    const document = this.parse(text);
    document.setIn(segments, document.createNode(value));
    return this.print(document);
  }

  /**
   * Deletes a key and its value.
   *
   * @param text - the YAML document.
   * @param segments - the key, from the root.
   * @returns the edited document. A mapping left without keys prints as `{}`, so it stays a
   *   mapping rather than becoming `null`. Removing an absent key changes nothing.
   * @remarks
   * A key repeated in its mapping (kept by `uniqueKeys: false`) is removed every time it appears:
   * the parser's `deleteIn` takes only the first, but the copy the config was read from may be any.
   * Each pass removes one pair, so the loop ends.
   */
  removeIn(text: string, segments: readonly string[]): string {
    const document = this.parse(text);
    while (document.hasIn(segments)) {
      document.deleteIn(segments);
    }
    return this.print(document);
  }

  private parse(text: string): Document {
    return parseDocument(text, { uniqueKeys: false });
  }

  /** `lineWidth: 0` keeps long scalars on one line instead of folding them. */
  private print(document: Document): string {
    return document.toString({ lineWidth: 0 });
  }
}
