import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IParsedYaml } from '@stainlex/source-positions';

import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { CheckFileDiagnosticService } from './check-file-diagnostic.service.js';
import type { SecretShapeService } from './secret-shape.service.js';
import type { TemplateParserService } from './template-parser.service.js';

/** Finds secrets written into a check file instead of read from the environment. */
export class LiteralSecretScannerService {
  /**
   * @param diagnosticService - locates and builds the diagnostics.
   * @param templateParserService - tells a literal from a value that holds a template.
   * @param secretShapeService - tells what looks like a secret.
   */
  constructor(
    private readonly diagnosticService: CheckFileDiagnosticService,
    private readonly templateParserService: TemplateParserService,
    private readonly secretShapeService: SecretShapeService,
  ) {}

  /**
   * Scans the plain values of a check: its `variables`, and each request step's headers, query, form fields and
   * multipart parts.
   *
   * @param path - the file's path.
   * @param positions - the parsed file.
   * @param file - the validated document.
   * @returns one `Monitor/LiteralSecret` warning per literal whose name is secret-shaped (`Authorization`,
   *   `X-API-Key`, `token`…) or whose text is (a credential, a JWT, a prefixed token, a high-entropy string). A
   *   value with any `{{…}}` in it is never flagged. The warning names the place, never the value.
   */
  scan(path: string, positions: IParsedYaml, file: IMonitorCheckFile): IDiagnostic[] {
    return this.listCandidates(file)
      .filter((candidate) => this.isLiteralSecret(candidate))
      .map((candidate) =>
        this.diagnosticService.build(
          'Monitor/LiteralSecret',
          DiagnosticSeverity.warning,
          `${candidate.name} holds a literal secret. Move it to an environment variable and write {{env.NAME}}.`,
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

  private listCandidates(file: IMonitorCheckFile): ILiteralCandidate[] {
    const fromMap = (
      map: Readonly<Record<string, string>> | undefined,
      segments: readonly string[],
    ): ILiteralCandidate[] =>
      Object.entries(map ?? {}).map(([name, value]) => ({
        name,
        value,
        segments: [...segments, name],
      }));
    return [
      ...fromMap(file.variables, ['variables']),
      ...file.steps.flatMap((step, index) => {
        const request = ['steps', String(index), 'request'];
        const parts = (step.request?.multipart ?? []).map((part, partIndex) => ({
          name: part.name,
          value: part.value,
          segments: [...request, 'multipart', String(partIndex), 'value'],
        }));
        return [
          ...fromMap(step.request?.headers, [...request, 'headers']),
          ...fromMap(step.request?.query, [...request, 'query']),
          ...fromMap(step.request?.form, [...request, 'form']),
          ...parts,
        ];
      }),
    ];
  }
}
