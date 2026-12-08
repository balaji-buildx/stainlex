/**
 * The four names of a streaming method's split params types
 * (`A types/completion_create_params.py:26-136@40155da`).
 */
export interface IStreamingSplitNames {
  /** The base `TypedDict` holding every param but the discriminator: `<base>Base`. */
  base: string;
  /** The base with the discriminator `Literal[False]`: `<base>NonStreaming`. */
  nonStreaming: string;
  /** The base with the discriminator `Required[Literal[True]]`: `<base>Streaming`. */
  streaming: string;
  /** The `Union` of the last two, the name `types/__init__.py` re-exports: `<base>`. */
  union: string;
}
