import { DomainException } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { DuplicateTargetWriterException } from '../exceptions/duplicate-target-writer.exception.js';
import { TargetCheckStep } from '../enums/target-check-step.enum.js';
import { ToolchainKind } from '../enums/toolchain-kind.enum.js';
import type { ILanguageProfile } from '../ports/language-profile.port.js';
import type { ITargetWriter } from '../ports/target-writer.port.js';
import { TargetWriterRegistryService } from './target-writer-registry.service.js';

/** A profile the registry never reads: it only holds the writer. */
const languageProfile: ILanguageProfile = {
  target: 'typescript',
  sourceCommentMarker: '//',
  clientMethodsFilePath: 'src/resources/top-level.ts',
  toMemberName: (name) => name,
  toArgumentName: (name) => name,
  toClientOptionName: (name) => name,
  toPropertyKey: (name) => name,
  toTypeName: (name) => name,
  toTitleWords: (name) => name,
  toPageAliasName: (itemModelName) => `${itemModelName}sPage`,
  toWebhookEventTypeName: (resourceClassName) => `${resourceClassName}Event`,
  toScalarLiteral: (value) => String(value),
  findWrittenStreaming: ({ streaming }) => streaming,
  listWrittenResources: () => [],
  listWrittenMethods: (methods) => [...methods],
  listWrittenWebhookMethods: ({ webhookUnwrapMethods }) => [...webhookUnwrapMethods],
  listWrittenModels: () => [],
  listModelOnlyResourcePaths: () => [],
  toModelOnlyFilePath: (resourcePath) => resourcePath.join('/'),
  isStreamedResponseKind: () => false,
  findResponseBodyTypeName: () => null,
  hasWrittenVerifiedWebhookMethod: () => false,
  hasWrittenWebSocketMethod: () => false,
  buildFileHeaderBlock: () => '',
};

const typescriptWriter: ITargetWriter = {
  target: 'typescript',
  reservedTypeNames: ['Array', 'Record'],
  checkCommands: [
    {
      step: TargetCheckStep.lint,
      command: 'tsc',
      toolchain: ToolchainKind.nodePackage,
      args: ['--noEmit'],
    },
    { step: TargetCheckStep.test, command: 'jest', toolchain: ToolchainKind.nodePackage, args: [] },
  ],
  languageProfile,
  inspect: () => ({ shapes: [], warnings: [] }),
  write: () => Promise.resolve([]),
};

/** Runs a function expected to throw and returns what it threw. */
function captureFailure(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe('TargetWriterRegistryService', () => {
  const registry = new TargetWriterRegistryService([typescriptWriter]);

  it("find('typescript') returns the writer; find('kotlin') returns null", () => {
    expect(registry.find('typescript')).toBe(typescriptWriter);
    expect(registry.find('kotlin')).toBeNull();
  });

  it("exposes the registered writer's check commands", () => {
    expect(registry.find('typescript')?.checkCommands).toEqual([
      {
        step: TargetCheckStep.lint,
        command: 'tsc',
        toolchain: ToolchainKind.nodePackage,
        args: ['--noEmit'],
      },
      {
        step: TargetCheckStep.test,
        command: 'jest',
        toolchain: ToolchainKind.nodePackage,
        args: [],
      },
    ]);
  });

  it('refuses two writers for one target, as an internal fault rather than a domain exception', () => {
    const construct = (): TargetWriterRegistryService =>
      new TargetWriterRegistryService([typescriptWriter, { ...typescriptWriter }]);

    expect(construct).toThrow(DuplicateTargetWriterException);
    expect(construct).toThrow("'typescript'");
    expect(captureFailure(construct)).not.toBeInstanceOf(DomainException);
  });
});
