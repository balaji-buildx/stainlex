// A protected member, an interface, and a re-export that gives its class as a type only.
export declare class Base {
  protected hidden: string;
  shown: string;
}
export interface Shape {
  size: number;
}
export { Base as ValueBase };
export type { Base as TypeOnlyBase };
