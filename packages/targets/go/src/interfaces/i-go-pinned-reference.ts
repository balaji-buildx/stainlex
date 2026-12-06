/**
 * Anything the F23 structural checklist reads a pinned Go SDK for: the pin's directory below
 * `test/reference/` (test support, M5b task 469).
 */
export interface IGoPinnedReference {
  /** The pin's directory below `test/reference/`, holding its `reference.json`. */
  readonly referenceDirectory: string;
}
