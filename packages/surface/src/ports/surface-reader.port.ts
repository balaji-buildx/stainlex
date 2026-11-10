import type { IPublicSurface } from '../interfaces/i-public-surface.js';

/**
 * Reads the public surface of one target's emitted SDK code (design §3.1.2).
 *
 * @remarks
 * It reads emitted code, never an SDK model, because a Stainless-generated baseline has none: one
 * reader serves both breaking-change detection (F41) and the parity proof. There is one adapter per
 * target.
 */
export interface ISurfaceReader {
  /** The target this reader understands, which it also writes into {@link IPublicSurface.target}. */
  readonly target: string;
  /**
   * Reads the public surface of the SDK in one directory.
   *
   * @param sdkDirectory - the absolute path of the SDK's root directory.
   * @returns the SDK's surface, its symbols sorted by ordinal comparison of their paths.
   */
  read(sdkDirectory: string): Promise<IPublicSurface>;
}
