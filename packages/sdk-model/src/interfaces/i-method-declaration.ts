import type { IMethodConfig } from '@stainlex/config';
import type { IDiagnosticLocation } from '@stainlex/diagnostics';

/**
 * One method declared for a resource, in the config or by an operation's `x-stainless-method`
 * (F6, F8), before it is bound.
 */
export interface IMethodDeclaration {
  /**
   * The config key tokens of the resource it belongs to, for example `['resources', 'accounts']`
   * or `['resources', '$client']`.
   */
  resourceKeyTokens: readonly string[];
  /** The snake_case method name, for example `list`. */
  name: string;
  /**
   * Its declaration in object form. A config shorthand is read as an object with that `endpoint`;
   * an `x-stainless-method` gets the `endpoint` of the operation it sits on.
   */
  declaration: IMethodConfig;
  /** Where it is declared: its config key, or the `x-stainless-method` key in the spec. */
  location: IDiagnosticLocation;
  /** As `IMethodBindingSource.annotationPointer`: the annotation's pointer, or `null` in the config. */
  annotationPointer: string | null;
}
