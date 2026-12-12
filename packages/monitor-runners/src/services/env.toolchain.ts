import {
  type IToolchain,
  ToolchainKind,
  UnresolvableToolchainException,
} from '@stainlex/writer-kit';

/**
 * The Lambda runner's `IToolchain` (F48, M16 task 1021): Deno from the layer, named by `STAINLEX_TOOLCHAIN_DENO`, and
 * no other toolchain.
 */
export class EnvToolchain implements IToolchain {
  /** @param denoPath - the Deno binary in the layer, run from the read-only mount with no copy (spike 1001). */
  constructor(private readonly denoPath: string) {}

  /**
   * Resolves Deno, the only toolchain the runner's script sandbox asks for.
   *
   * @param kind - the toolchain.
   * @returns the Deno binary's path.
   * @throws UnresolvableToolchainException for any other kind: a wiring fault, as no other toolchain is in the layer.
   */
  resolve(kind: ToolchainKind): string {
    if (kind !== ToolchainKind.deno) {
      throw new UnresolvableToolchainException(kind);
    }
    return this.denoPath;
  }
}
