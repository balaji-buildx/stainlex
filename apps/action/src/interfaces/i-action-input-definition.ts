/**
 * One input or output the action declares in its generated `action.yml` (F40).
 */
export interface IActionInputDefinition {
  /** The name a workflow writes under `with:`, read back from `INPUT_<NAME>`. */
  name: string;
  /** What the input means, written into the metadata. */
  description: string;
  /** The default the metadata declares, or `null` when the upstream action documents none. */
  defaultValue: string | null;
}
