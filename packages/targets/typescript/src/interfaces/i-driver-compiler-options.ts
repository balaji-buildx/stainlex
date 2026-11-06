/**
 * The compiler options the conformance driver's tsconfig sets over the SDK's own: emit the driver and
 * the SDK together as CommonJS, with no declarations and no source maps.
 */
export interface IDriverCompilerOptions {
  /** `false`: the driver is compiled to run, unlike the SDK's check-only tsconfig. */
  noEmit: boolean;
  /** Where the compiled files go, relative to `conformance/`: `../build`. */
  outDir: string;
  /** The fixture root, relative to `conformance/`, so `build/` mirrors `conformance/` and `sdk/`. */
  rootDir: string;
  /** `commonjs`, stated rather than inherited, for the driver's `__dirname` and dynamic import. */
  module: string;
  /** `node`, stated with `module`, so the extensionless SDK import resolves. */
  moduleResolution: string;
  /** `false`: the driver ships no declarations. */
  declaration: boolean;
  /** `false`: no declaration maps. */
  declarationMap: boolean;
  /** `false`: no source maps. */
  sourceMap: boolean;
}
