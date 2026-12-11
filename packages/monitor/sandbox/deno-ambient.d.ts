// The few Deno globals and `npm:` modules the Runscope shim touches, declared so tsc and type-aware ESLint check the shim
// under Node's toolchain (F48, task 957). Deno itself runs the shim with its own types and never reads this file.

/** A library handed to the script untouched; the shim never reads into it. */
interface IScriptLibrary {
  readonly scriptLibraryBrand?: never;
}

/** Chai's `AssertionError`, as the shim reads it. */
interface IChaiAssertionError extends Error {
  readonly actual?: unknown;
  readonly expected?: unknown;
  readonly showDiff?: boolean;
}

/** Chai's `assert`: callable, with one function per assertion. */
interface IChaiAssert {
  (...values: unknown[]): void;
  readonly [name: string]: unknown;
}

/** The parts of Chai the shim reads. */
interface IChai extends IScriptLibrary {
  readonly assert: IChaiAssert;
  readonly AssertionError: new (message?: string) => IChaiAssertionError;
}

/** Deno's standard input, as the shim reads it. */
interface IDenoStdin {
  readonly readable: ReadableStream<Uint8Array>;
}

/** Deno's standard output, as the shim writes it. */
interface IDenoStdout {
  readonly writable: WritableStream<Uint8Array>;
}

/** The parts of the `Deno` namespace the shim uses. */
interface IDenoNamespace {
  readonly stdin: IDenoStdin;
  readonly stdout: IDenoStdout;
  exit(code?: number): never;
}

declare const Deno: IDenoNamespace;

declare module 'npm:chai@4.3.8' {
  const chai: IChai;
  export default chai;
}

declare module 'npm:crypto-js@3.1.2' {
  const CryptoJS: IScriptLibrary;
  export default CryptoJS;
}

declare module 'npm:moment@2.29.4' {
  const moment: IScriptLibrary;
  export default moment;
}

declare module 'npm:underscore@1.13.6' {
  const underscore: IScriptLibrary;
  export default underscore;
}
