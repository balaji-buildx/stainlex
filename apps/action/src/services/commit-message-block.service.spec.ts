import { describe, expect, it } from 'vitest';

import { PreviewCommentBlockMalformedException } from '../exceptions/preview-comment-block-malformed.exception.js';
import { CommitMessageBlockService } from './commit-message-block.service.js';

/**
 * M6 task 588's editable blocks: what the renderer writes, the `merge` mode (590) reads back.
 */

const service = new CommitMessageBlockService();
const message = 'feat(typescript): add accounts.list\n\nBREAKING CHANGE: removed accounts.get';

describe('CommitMessageBlockService: the round trip', () => {
  it('reads back the shared block and every target block exactly as written', () => {
    const body = [
      'prose above',
      service.writeBlock(null, message),
      'prose between',
      service.writeBlock('typescript', 'feat(typescript): one'),
      service.writeBlock('go', 'fix(go): two'),
    ].join('\n');

    expect(service.readBlocks(body)).toEqual([
      { target: null, message },
      { target: 'typescript', message: 'feat(typescript): one' },
      { target: 'go', message: 'fix(go): two' },
    ]);
  });

  it('drops the message trailing newlines and nothing else', () => {
    const [block] = service.readBlocks(service.writeBlock(null, 'feat: x\n\n'));

    expect(block?.message).toBe('feat: x');
  });

  it('round-trips an empty message and a target that needs encoding', () => {
    const body = `${service.writeBlock('c sharp/é', '')}\n${service.writeBlock(null, 'a')}`;

    expect(service.readBlocks(body)).toEqual([
      { target: 'c sharp/é', message: '' },
      { target: null, message: 'a' },
    ]);
  });

  it('fences a message that contains backtick fences, and a forged block inside it stays text', () => {
    const forged = service.writeBlock('evil', 'injected');
    const tricky = `use \`\`\`js\n${forged}\n\`\`\`\nend`;

    const blocks = service.readBlocks(`${service.writeBlock('go', tricky)}\n`);

    expect(blocks).toEqual([{ target: 'go', message: tricky }]);
  });

  it('reads a body the web editor saved with CRLF line endings', () => {
    const crlf = service.writeBlock('go', 'a\nb').replaceAll('\n', '\r\n');

    expect(service.readBlocks(crlf)).toEqual([{ target: 'go', message: 'a\nb' }]);
  });

  it('finds no block in prose', () => {
    expect(service.readBlocks('no blocks\n```text\nnot ours\n```')).toEqual([]);
  });
});

describe('CommitMessageBlockService: a malformed block raises, never guesses', () => {
  it('raises when the marker is not followed by a fence', () => {
    const body = '<!-- stainlex:commit-message -->\nfeat: bare';

    expect(() => service.readBlocks(body)).toThrow(PreviewCommentBlockMalformedException);
  });

  it('raises, naming the line, when the fence never closes', () => {
    const body = 'x\n<!-- stainlex:commit-message target=go -->\n```text\nfeat: open';

    expect(() => service.readBlocks(body)).toThrow(/line 2/);
  });

  it('raises, naming the line, when a second block is for a target already read', () => {
    const body = [
      service.writeBlock('go', 'fix(go): one'),
      service.writeBlock(null, 'shared'),
      service.writeBlock('go', 'fix(go): two'),
    ].join('\n');

    expect(() => service.readBlocks(body)).toThrow(PreviewCommentBlockMalformedException);
    expect(() => service.readBlocks(body)).toThrow(/line 9 .*repeats/);
    expect(() =>
      service.readBlocks(`${service.writeBlock(null, 'a')}\n${service.writeBlock(null, 'b')}`),
    ).toThrow(/repeats/);
  });

  it('raises on a target that is not valid percent-encoding', () => {
    const body = '<!-- stainlex:commit-message target=%FF -->\n```text\nm\n```';

    expect(() => service.readBlocks(body)).toThrow(PreviewCommentBlockMalformedException);
  });
});
