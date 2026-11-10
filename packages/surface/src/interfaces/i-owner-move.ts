/** One declaration whose members are listed under another owner path in the head than in the base. */
export interface IOwnerMove {
  /** The declaration's identity (see `ISurfaceOwner.declaration`). */
  declaration: string;
  /** The owner path its members were listed under in the base. */
  from: string;
  /** The owner path its members are listed under in the head. */
  to: string;
}
