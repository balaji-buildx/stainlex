import type { ICasingModel } from '@stainlex/sdk-model';

import type { GoSurface } from '../enums/go-surface.enum.js';

/**
 * What a Go name is resolved with: the SDK model's casing and the Go surface being written, because
 * the two surfaces name some things differently (`json`, digit-leading enum values).
 */
export interface IGoNamingContext {
  /** The SDK model's casing. */
  casing: ICasingModel;
  /** The Go surface the name is written for. */
  surface: GoSurface;
}
