import type { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import type { ISurfaceParameter } from './i-surface-parameter.js';

/**
 * One public symbol of an SDK, one per path, in the neutral surface model (design §3.1.1).
 */
export interface ISurfaceSymbol {
  /**
   * Where a caller reaches the symbol, unique within one surface: `.` joins a container to what it
   * holds (`Client.messages.create`) and `#` joins a type to an instance member (`Message#role`).
   *
   * These two separators are the one form for every target. A reader whose language writes paths
   * another way (a Python module path `anthropic/types`, a Go import path) normalises them into it, so
   * one ignore entry and one diagnostic location read alike everywhere.
   */
  path: string;
  /** What the symbol is. */
  kind: SurfaceSymbolKind;
  /**
   * The symbol's type as normalised text: a property's or a value's type, a callable's signature
   * text (its parameter and return types, so a narrowed parameter type shows), or a type
   * declaration's own text. The reader normalises it, so equal text means an equal type on every OS.
   */
  typeText: string;
  /** Whether a caller may leave the symbol out, as with an optional property. */
  isOptional: boolean;
  /** Whether the symbol's value may be null (`null`, `None`, or a nil-able Go type). */
  isNullable: boolean;
  /** A callable's parameters in declaration order; empty for a symbol that is not callable. */
  parameters: ISurfaceParameter[];
}
