import type { IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** A spec whose `Money` schema three operations use and whose `Note` schema two use. */
const specYaml = `openapi: 3.0.3
info: { title: Ledger API, version: 1.0.0 }
paths:
  /ledgers/{ledger_id}:
    get:
      parameters:
        - { name: ledger_id, in: path, required: true, schema: { type: string } }
      responses:
        '200':
          description: A ledger.
          content:
            application/json:
              schema:
                type: object
                properties:
                  balance: { $ref: '#/components/schemas/Money' }
                  note: { $ref: '#/components/schemas/Note' }
  /transfers:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                amount: { $ref: '#/components/schemas/Money' }
                note: { $ref: '#/components/schemas/Note' }
      responses:
        '204': { description: Done. }
  /fees:
    get:
      responses:
        '200':
          description: The fee.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Money' }
components:
  schemas:
    Money:
      type: object
      properties:
        amount: { type: integer }
        currency: { type: string }
    Note:
      type: object
      properties:
        text: { type: string }
`;

/**
 * Builds the ledger spec with a config through the real pipeline.
 *
 * @param resourcesYaml - the `resources:` section's body, already indented.
 * @returns every finding of the load and the SDK-model build.
 */
async function buildLedger(resourcesYaml: string): Promise<readonly IDiagnostic[]> {
  const { diagnostics } = await buildInlineSdkModel(
    specYaml,
    `organization: { name: ledger }
environments: {}
readme: {}
resources:
${resourcesYaml}`,
  );
  return diagnostics;
}

/** The three methods that use `Money`. */
const ledgerMethods = [
  '  ledgers:',
  '    methods:',
  '      retrieve: get /ledgers/{ledger_id}',
  '  transfers:',
  '    methods:',
  '      create: post /transfers',
  '  fees:',
  '    methods:',
  '      retrieve: get /fees',
  '',
].join('\n');

describe('ModelRecommendationService', () => {
  it('a schema used by three methods raises Model/Recommended', async () => {
    const diagnostics = await buildLedger(ledgerMethods);
    const recommendations = diagnostics.filter(({ code }) => code === 'Model/Recommended');

    expect(
      recommendations.map(({ severity, message, location }) => [
        severity,
        message,
        location.spec?.jsonPointer,
      ]),
    ).toEqual([
      [
        'note',
        "The schema '#/components/schemas/Money' is used by 3 methods (ledgers.retrieve, transfers.create, fees.retrieve) but is not a model.",
        '/components/schemas/Money',
      ],
    ]);
  });

  it('does not recommend a schema already declared as a model', async () => {
    const diagnostics = await buildLedger(
      `  $shared:\n    models: { money: Money }\n${ledgerMethods}`,
    );

    expect(diagnostics.filter(({ code }) => code === 'Model/Recommended')).toEqual([]);
  });

  it('settings.suggest_all_potential_models recommends every schema a method uses, not only repeated ones, as a Note', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      specYaml,
      `organization: { name: ledger }
environments: {}
readme: {}
settings: { suggest_all_potential_models: true }
resources:
${ledgerMethods}`,
    );

    expect(
      diagnostics
        .filter(({ code }) => code === 'Model/Recommended')
        .map(({ severity, message }) => [severity, message]),
    ).toEqual([
      [
        'note',
        "The schema '#/components/schemas/Money' is used by 3 methods (ledgers.retrieve, transfers.create, fees.retrieve) but is not a model.",
      ],
      [
        'note',
        "The schema '#/components/schemas/Note' is used by 2 methods (ledgers.retrieve, transfers.create) but is not a model.",
      ],
    ]);
    expect(
      diagnostics.filter(
        ({ location }) => location.config?.keyPath === 'settings.suggest_all_potential_models',
      ),
    ).toEqual([]);
  });
});
