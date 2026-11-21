import { join } from 'node:path';

import { DiagnosticSeverity, FailOnThreshold } from '@stainlex/diagnostics';
import { hostedServiceActionInputs } from '@stainlex/repo';
import { describe, expect, it } from 'vitest';

import { buildModeInputs } from '../constants/build-mode.constant.js';
import { commentModeInputs } from '../constants/comment-mode.constant.js';
import { previewModeInputs } from '../constants/preview-comment.constant.js';
import { syncModeInputs } from '../constants/sync-mode.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { ActionInputInvalidException } from '../exceptions/action-input-invalid.exception.js';
import { ActionInputService } from './action-input.service.js';

/** The `INPUT_*` variable GitHub sets for an input (P8: hosted names come from the constant). */
function toInputVariable(name: string): string {
  return `INPUT_${name.toUpperCase()}`;
}

describe('ActionInputService', () => {
  const service = new ActionInputService();

  it.each([ActionMode.build, ActionMode.preview, ActionMode.merge])(
    'the %s sub-action entry path selects its mode',
    (mode) => {
      const entryPath = join('/action', 'dist', mode, 'index.mjs');

      expect(service.resolveMode(entryPath)).toBe(mode);
    },
  );

  it('an entry path outside every mode directory is invalid usage', () => {
    const entryPath = join('/action', 'dist', 'main.mjs');

    expect(() => service.resolveMode(entryPath)).toThrow(ActionInputInvalidException);
  });

  it('reads the honoured inputs and treats an empty one as unset', () => {
    const inputs = service.readInputs({
      INPUT_OAS_PATH: 'openapi.yml',
      INPUT_CONFIG_PATH: '',
    });

    expect([...inputs.values]).toEqual([['oas_path', 'openapi.yml']]);
    expect(inputs.failOn).toBe(FailOnThreshold.error);
    expect(inputs.guessConfig).toBe(false);
    expect(inputs.ignoredInputs).toEqual([]);
  });

  it('maps fail_on onto the --fail-on threshold', () => {
    expect(service.readInputs({ INPUT_FAIL_ON: 'warning' }).failOn).toBe(FailOnThreshold.warning);
    expect(service.readInputs({ INPUT_FAIL_ON: 'never' }).failOn).toBe(FailOnThreshold.never);
  });

  it('refuses a fail_on or guess_config value it cannot read', () => {
    expect(() => service.readInputs({ INPUT_FAIL_ON: 'sometimes' })).toThrow(
      ActionInputInvalidException,
    );
    expect(() => service.readInputs({ INPUT_GUESS_CONFIG: 'yes' })).toThrow(
      ActionInputInvalidException,
    );
  });

  it('reads multiple_commit_messages as true, false or unset, and refuses any other value', () => {
    expect(
      service.readInputs({ INPUT_MULTIPLE_COMMIT_MESSAGES: 'true' }).multipleCommitMessages,
    ).toBe(true);
    expect(
      service.readInputs({ INPUT_MULTIPLE_COMMIT_MESSAGES: 'FALSE' }).multipleCommitMessages,
    ).toBe(false);
    expect(service.readInputs({}).multipleCommitMessages).toBeNull();
    expect(() => service.readInputs({ INPUT_MULTIPLE_COMMIT_MESSAGES: 'both' })).toThrow(
      ActionInputInvalidException,
    );
  });

  it('reads make_comment as true when unset, and refuses a value that is not a boolean', () => {
    expect(service.readInputs({}).makeComment).toBe(true);
    expect(service.readInputs({ INPUT_MAKE_COMMENT: 'true' }).makeComment).toBe(true);
    expect(service.readInputs({ INPUT_MAKE_COMMENT: 'false' }).makeComment).toBe(false);
    expect(() => service.readInputs({ INPUT_MAKE_COMMENT: 'sometimes' })).toThrow(
      ActionInputInvalidException,
    );
  });

  it('takes the marked-comment author from preview_comment_author, else github-actions[bot]', () => {
    const toAuthor = (environment: NodeJS.ProcessEnv): string | undefined =>
      service.toGithubHostSettings('o/r', service.readInputs(environment), {}).markedCommentAuthor;

    expect(toAuthor({})).toBe('github-actions[bot]');
    expect(toAuthor({ INPUT_PREVIEW_COMMENT_AUTHOR: 'release-bot' })).toBe('release-bot');
  });

  it.each([
    [ActionMode.build, buildModeInputs],
    [ActionMode.preview, previewModeInputs],
    [ActionMode.sync, syncModeInputs],
  ])(
    '%s mode notes preview_comment_author as unused; comment mode reads it',
    (mode, modeInputs) => {
      const inputs = service.readInputs({ INPUT_PREVIEW_COMMENT_AUTHOR: 'release-bot' });

      expect(
        service
          .toUnusedInputNotes(inputs, mode, modeInputs)
          .map(({ code, message }) => [code, message]),
      ).toEqual([
        [
          'Action/InputNotUsed',
          `\`preview_comment_author\` is set but ${mode} mode does not use it, so it had no effect.`,
        ],
      ]);
      expect(service.toUnusedInputNotes(inputs, ActionMode.comment, commentModeInputs)).toEqual([]);
    },
  );

  it('the three hosted-service inputs give three Migration/HostedServiceKey Notes', () => {
    const environment = Object.fromEntries(
      hostedServiceActionInputs.map((name) => [toInputVariable(name), 'set']),
    );

    const notes = service.toInputNotes(service.readInputs(environment));

    expect(notes.map((note) => [note.code, note.severity])).toEqual(
      hostedServiceActionInputs.map(() => ['Migration/HostedServiceKey', DiagnosticSeverity.note]),
    );
    expect(notes.map((note) => note.message.split('`')[1])).toEqual(hostedServiceActionInputs);
  });

  it('guess_config with no assist plugin raises Action/GuessConfigWithoutAssist', () => {
    const notes = service.toInputNotes(service.readInputs({ INPUT_GUESS_CONFIG: 'true' }));

    expect(notes.map((note) => note.code)).toEqual(['Action/GuessConfigWithoutAssist']);
  });
});
