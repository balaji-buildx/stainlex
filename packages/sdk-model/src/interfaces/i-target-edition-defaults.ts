/**
 * The target defaults an edition switches on, resolved by the edition service for the target model
 * to apply (F22, F23, F39).
 */
export interface ITargetEditionDefaults {
  /** Whether the Go edition turns `nullable_map_items` on by default (`go.2026-04-15`). */
  isNullableMapItemsDefault: boolean;
  /** Whether the Python edition uses uv by default (`python.2025-11-20`, `pythonUv`). */
  isPythonUvDefault: boolean;
}
