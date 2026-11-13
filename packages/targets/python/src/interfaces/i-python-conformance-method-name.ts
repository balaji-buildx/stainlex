import type { IConformanceMethodName, IConformanceNamePair } from '@stainlex/writer-kit';

/**
 * How the Python driver reaches one SDK method, with the keyword each argument is passed under.
 *
 * @remarks
 * The Python driver passes every argument by keyword (M5 task 424), so `positionalArguments` is
 * empty, and a scenario's argument, keyed by wire name, is renamed to the method's Python parameter.
 */
export interface IPythonConformanceMethodName extends IConformanceMethodName {
  /** Each argument the method takes: its wire name, then its Python keyword, in parameter order. */
  argumentNames: IConformanceNamePair[];
}
