import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { goRegistry } from '../constants/go-publish.constant.js';
import type { IDoctorCheck } from '../interfaces/i-doctor-check.js';
import type { IRegistryPublisher } from '../ports/registry-publisher.port.js';

/**
 * Publishes the Go module by tag alone: no workflow, no script and no release doctor check (F39,
 * M6 task 581).
 *
 * @remarks
 * Stainless's Go docs say merging the release PR creates a `vX.Y.Z` tag and the module proxy serves it
 * (F39 table, F23). The tag is created by `ReleasePublicationService` (F38, task 576), so this adapter
 * has nothing to write. It exists so that every target names its publication path through
 * `IRegistryPublisher`, and so that a Go target gets no publish files, which in turn gives it no
 * release doctor (`ReleaseDoctorService` writes one only where a publisher wrote files).
 *
 * What the Go tooling does with that tag is documented, not run by this class:
 * - a version tag in a repository whose module is at the root is named exactly like the version
 *   ([Go modules reference, "Mapping versions to commits"](https://go.dev/ref/mod#vcs-version));
 *   a module in a subdirectory needs the directory as a tag prefix, which this publisher does not
 *   handle: the SDK module is the repository root;
 * - a module proxy is `GET $base/$module/@v/list`, `.info`, `.mod` and `.zip`, and a site "serving from
 *   a fixed file system (including a `file://` URL)" can be one
 *   ([reference, "GOPROXY protocol"](https://go.dev/ref/mod#goproxy-protocol)); this is what the
 *   task 581 spec resolves the tag through;
 * - proxy.golang.org may not show a new version right away: with a semantically versioned tag
 *   pushed, `go get module@version` makes it available "within one minute", and a version requested
 *   before its tag existed can take up to 30 minutes ([proxy.golang.org](https://proxy.golang.org/)).
 *
 * UNCONFIRMED: that the public proxy's lookup of a tag created by stainlex's own push behaves as it
 * does for a tag a person pushes; no run against proxy.golang.org is made (no network in the specs).
 */
export class GoRegistryPublisher implements IRegistryPublisher {
  /** Go. */
  readonly registry: string = goRegistry;

  /**
   * Lists nothing: the release tag is the publication.
   *
   * @param _model - the SDK model; Go reads nothing from it.
   * @returns an empty list.
   */
  listFiles(_model: ISdkModel): IOutputFile[] {
    return [];
  }

  /**
   * Lists nothing: Go publishes with no secret.
   *
   * @param _model - the SDK model.
   * @returns an empty list.
   */
  listDoctorChecks(_model: ISdkModel): IDoctorCheck[] {
    return [];
  }
}
