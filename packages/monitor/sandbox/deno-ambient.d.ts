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

/** The hash algorithms of CryptoJS the shim names. */
interface ICryptoJsAlgorithms {
  readonly SHA1: IScriptLibrary;
}

/** The options of `CryptoJS.PBKDF2`; each one a script leaves out takes the library's default. */
interface ICryptoJsPbkdf2Options {
  readonly keySize?: number;
  readonly iterations?: number;
  readonly hasher?: IScriptLibrary;
}

/** The parts of CryptoJS the shim reads; the rest is handed to the script untouched. */
interface ICryptoJs extends IScriptLibrary {
  readonly algo: ICryptoJsAlgorithms;
  PBKDF2(
    password: string | IScriptLibrary,
    salt: string | IScriptLibrary,
    options?: ICryptoJsPbkdf2Options,
  ): IScriptLibrary;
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

declare module 'npm:crypto-js@4.2.0' {
  const CryptoJS: ICryptoJs;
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
