import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { WorkspaceRelativePathService } from './workspace-relative-path.service.js';

const service = new WorkspaceRelativePathService();

/** The workspace root of every case, absolute and POSIX on the platform running the spec. */
const parentOfRoot = process.platform === 'win32' ? 'C:/work' : '/work';
const root = `${parentOfRoot}/acme`;

/**
 * A diagnostic with a spec location, a message and a fix.
 */
function diagnosticAt(file: string, message: string, fix: string | null = null): IDiagnostic {
  return {
    code: 'OpenAPISpecFatalError',
    severity: DiagnosticSeverity.fatal,
    message,
    location: { spec: { file, line: 1, column: 1, jsonPointer: '' }, config: null },
    target: null,
    fix,
  };
}

describe('WorkspaceRelativePathService', () => {
  it('makes a location file below the root relative, POSIX-separated, in its message and fix too', () => {
    const [diagnostic] = service.toRelativeDiagnostics(
      [
        diagnosticAt(
          `${root}/specs/openapi.yml`,
          `The spec file ${root}/specs/openapi.yml cannot be read.`,
          `Check ${root}/specs/openapi.yml.`,
        ),
      ],
      root,
    );

    expect(diagnostic?.location.spec?.file).toBe('specs/openapi.yml');
    expect(diagnostic?.message).toBe('The spec file specs/openapi.yml cannot be read.');
    expect(diagnostic?.fix).toBe('Check specs/openapi.yml.');
  });

  it('makes a location file outside the root relative with .., in its message too', () => {
    const [diagnostic] = service.toRelativeDiagnostics(
      [
        diagnosticAt(
          `${parentOfRoot}/api/openapi.yml`,
          `The spec file ${parentOfRoot}/api/openapi.yml does not exist.`,
        ),
      ],
      root,
    );

    expect(diagnostic?.location.spec?.file).toBe('../api/openapi.yml');
    expect(diagnostic?.message).toBe('The spec file ../api/openapi.yml does not exist.');
  });

  it('writes the root itself as ., and leaves a sibling directory sharing its prefix alone', () => {
    const [diagnostic] = service.toRelativeDiagnostics(
      [
        {
          ...diagnosticAt(
            `${root}/openapi.yml`,
            `${root} holds two configs; ${root}-old holds none.`,
          ),
          location: { spec: null, config: null },
        },
      ],
      root,
    );

    expect(diagnostic?.message).toBe(`. holds two configs; ${root}-old holds none.`);
  });

  it('leaves a remote document URL and an already relative path unchanged', () => {
    const diagnostics = service.toRelativeDiagnostics(
      [
        diagnosticAt('https://example.com/schemas/card.yaml', 'Remote.'),
        diagnosticAt('.stainlex/workspace.json', 'Pinned.'),
      ],
      root,
    );

    expect(diagnostics.map((diagnostic) => diagnostic.location.spec?.file)).toEqual([
      'https://example.com/schemas/card.yaml',
      '.stainlex/workspace.json',
    ]);
  });

  it('makes a written target output path relative to the root', () => {
    expect(
      service.toRelativeWrittenTargets(
        [{ target: 'typescript', outputPath: `${root}/out/typescript`, fileCount: 3 }],
        root,
      ),
    ).toEqual([{ target: 'typescript', outputPath: 'out/typescript', fileCount: 3 }]);
  });
});
