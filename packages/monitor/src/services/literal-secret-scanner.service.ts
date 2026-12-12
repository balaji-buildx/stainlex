import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import type { MonitorFileRewriterService } from './monitor-file-rewriter.service.js';
import type { SecretShapeService } from './secret-shape.service.js';
import type { TemplateParserService } from './template-parser.service.js';

/** Finds secrets written into a monitor file instead of read from the environment. */
export class LiteralSecretScannerService {
  /**
   * @param diagnosticService - locates and builds the diagnostics.
   * @param templateParserService - tells a literal from a value that holds a template.
   * @param secretShapeService - tells what looks like a secret.
   * @param monitorFileRewriterService - walks the values to test: the same places the Runscope importer moves a
   *   secret from, so the warning and the importer never disagree on where a literal can sit.
   */
  constructor(
    private readonly diagnosticService: CheckFileDiagnosticService,
    private readonly templateParserService: TemplateParserService,
    private readonly secretShapeService: SecretShapeService,
    private readonly monitorFileRewriterService: MonitorFileRewriterService,
  ) {}

  /**
   * Scans a check file at every place {@link MonitorFileRewriterService.rewriteCheck} walks: variables, the URL and
   * path, headers, query, form and multipart values, `json` bodies, `text` bodies (pair by pair when form-encoded),
   * `with` payloads, string assertion values and script string literals.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns one `Monitor/LiteralSecret` warning per literal whose name is secret-shaped (`Authorization`,
   *   `api_key`, `token`…) or whose text is (a credential, a JWT, a prefixed token, a high-entropy string). A
   *   value with any `{{…}}` in it is never flagged. The warning names the place, never the value.
   */
  scan(path: string, positions: IParsedYaml, file: IMonitorCheckFile): IDiagnostic[] {
    return this.warn(
      path,
      positions,
      this.collect((replace) => this.monitorFileRewriterService.rewriteCheck(file, replace)),
    );
  }

  /**
   * Scans `environments.yml`: each environment's base URL, variables and headers.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns the warnings, as {@link scan} does.
   */
  scanEnvironments(
    path: string,
    positions: IParsedYaml,
    file: IMonitorEnvironmentsFile,
  ): IDiagnostic[] {
    return this.warn(
      path,
      positions,
      this.collect((replace) => this.monitorFileRewriterService.rewriteEnvironments(file, replace)),
    );
  }

  /** Records every literal a rewrite walks, giving each back unchanged. */
  private collect(
    walk: (replace: (candidate: ILiteralCandidate) => string) => void,
  ): ILiteralCandidate[] {
    const candidates: ILiteralCandidate[] = [];
    walk((candidate) => {
      candidates.push(candidate);
      return candidate.value;
    });
    return candidates;
  }

  private warn(
    path: string,
    positions: IParsedYaml,
    candidates: readonly ILiteralCandidate[],
  ): IDiagnostic[] {
    return candidates
      .filter((candidate) => this.isLiteralSecret(candidate))
      .map((candidate) =>
        this.diagnosticService.build(
          'Monitor/LiteralSecret',
          DiagnosticSeverity.warning,
          `${candidate.name === '' ? 'A literal value' : candidate.name} holds a literal secret. Move it to an environment variable and write {{env.NAME}}.`,
          this.diagnosticService.locate(path, positions, candidate.segments),
        ),
      );
  }

  private isLiteralSecret(candidate: ILiteralCandidate): boolean {
    const { name, value } = candidate;
    const tokens = this.templateParserService.parse(value);
    const isLiteral = tokens.every((token) => token.kind === TemplateTokenKind.literal);
    return (
      value !== '' &&
      isLiteral &&
      (this.secretShapeService.isSecretName(name, value) ||
        this.secretShapeService.isSecretValue(
          value,
          this.secretShapeService.toHeaderName(candidate),
        ))
    );
  }
}
