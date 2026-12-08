/**
 * Where one edit of a synthetic adoption spec patch (`test/fixtures/adoption/spec-patches`, task 641)
 * lands. Each anchor is found the same way in every fixture's spec and config, so the ten patches
 * stay fixture-independent.
 */
export enum AdoptionPatchTarget {
  /** The spec's root map. */
  specRoot = 'specRoot',
  /** The first operation a config method binds, in config order. */
  anchorOperation = 'anchorOperation',
  /** The config resource whose method binds the anchor operation. */
  configAnchorResource = 'configAnchorResource',
  /** The component schema of the first bound operation's JSON request body. */
  anchorRequestSchema = 'anchorRequestSchema',
  /**
   * The component schema of the first bound operation's JSON success response that holds a property
   * with a one-line description.
   */
  anchorResponseSchema = 'anchorResponseSchema',
  /** That schema's first property with a one-line description: the custom overlay edits its line. */
  anchorProperty = 'anchorProperty',
  /** The first map, depth first through `components.schemas`, whose `enum` lists only strings. */
  firstStringEnum = 'firstStringEnum',
}
