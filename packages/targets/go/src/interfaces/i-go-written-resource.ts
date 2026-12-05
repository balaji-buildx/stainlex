import type { IResourceModel } from '@stainlex/sdk-model';

/**
 * A resource the Go target writes, top-level or nested, with the names that reach it: each is
 * written as a service of its own, named from its whole path (`InstanceVolumeService` for
 * `instances.volumes`, H:instancevolume.go:24@8dd4897).
 */
export interface IGoWrittenResource extends IResourceModel {
  /** The snake_case names from the top-level resource down to this one, for example `instances`, `volumes`. */
  resourcePath: readonly string[];
}
