import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import type { LiteralCandidateCollectorService } from './literal-candidate-collector.service.js';
import type { SecretShapeService } from './secret-shape.service.js';
import type { TemplateParserService } from './template-parser.service.js';

/** Finds secrets written into a monitor file instead of read from the environment. */
export class LiteralSecretScannerService {
  /**
   * @param diagnosticService - locates and builds the diagnostics.
   * @param templateParserService - tells a literal from a value that holds a template.
   * @param secretShapeService - tells what looks like a secret.
   * @param literalCandidateCollectorService - lists the values to test.
   */
  constructor(
    private readonly diagnosticService: CheckFileDiagnosticService,
    private readonly templateParserService: TemplateParserService,
    private readonly secretShapeService: SecretShapeService,
    private readonly literalCandidateCollectorService: LiteralCandidateCollectorService,
  ) {}

  /**
   * Scans a check file: variables, headers, query, form and multipart values, `json` and `text` bodies, the URL,
   * `with` payloads and script string literals.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns one `Monitor/LiteralSecret` warning per literal whose name is secret-shaped (`Authorization`,
   *   `api_key`, `token`…) or whose text is (a credential, a JWT, a prefixed token, a high-entropy string). A
   *   value with any `{{…}}` in it is never flagged. The warning names the place, never the value.
   */
  scan(path: string, positions: IParsedYaml, file: IMonitorCheckFile): IDiagnostic[] {
    return this.warn(path, positions, this.literalCandidateCollectorService.collectCheck(file));
  }

  /**
   * Scans `environments.yml`: each environment's variables and headers.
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
      this.literalCandidateCollectorService.collectEnvironments(file),
    );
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
          `${candidate.name === '' ? 'A script string' : candidate.name} holds a literal secret. Move it to an environment variable and write {{env.NAME}}.`,
          this.diagnosticService.locate(path, positions, candidate.segments),
        ),
      );
  }

  private isLiteralSecret({ name, value }: ILiteralCandidate): boolean {
    const tokens = this.templateParserService.parse(value);
    const isLiteral = tokens.every((token) => token.kind === TemplateTokenKind.literal);
    return (
      value !== '' &&
      isLiteral &&
      (this.secretShapeService.isSecretName(name) || this.secretShapeService.isSecretValue(value))
    );
  }
}
