// `null` and `undefined` at the top of a type, each of which is a different surface.
export interface Nullability {
  nullable: string | null;
  undefinable: string | undefined;
  optional?: string | undefined;
}
