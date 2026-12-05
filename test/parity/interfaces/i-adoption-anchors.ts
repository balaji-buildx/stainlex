import type { YAMLMap } from 'yaml';

/**
 * The nodes a synthetic adoption spec patch edits (task 641), found once per spec and config. Each is
 * described on `AdoptionPatchTarget`.
 */
export interface IAdoptionAnchors {
  /** The spec's root map. */
  specRoot: YAMLMap;
  /** The first bound operation. */
  operation: YAMLMap;
  /** Its path, such as `/health`. */
  operationPath: string;
  /** The config resource that binds it. */
  resource: YAMLMap;
  /** The first bound operation's JSON request body schema. */
  requestSchema: YAMLMap;
  /** The first bound JSON success response schema with a property described on one line. */
  responseSchema: YAMLMap;
  /** That property. */
  property: YAMLMap;
  /** The first map whose `enum` lists only strings. */
  stringEnum: YAMLMap;
}
