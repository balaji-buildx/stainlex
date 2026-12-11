import { describe, expect, it } from 'vitest';

import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import { TemplateParserService } from './template-parser.service.js';

const parser = new TemplateParserService();

describe('TemplateParserService', () => {
  it('finds variables, environment names and literal text', () => {
    expect(parser.parse('{{baseUrl}}/o/{{ownerId}}?k={{env.API_KEY}}')).toEqual([
      { kind: TemplateTokenKind.variable, text: 'baseUrl' },
      { kind: TemplateTokenKind.literal, text: '/o/' },
      { kind: TemplateTokenKind.variable, text: 'ownerId' },
      { kind: TemplateTokenKind.literal, text: '?k=' },
      { kind: TemplateTokenKind.environment, text: 'API_KEY' },
    ]);
  });

  it('writes a backslash-escaped {{ as a literal {{ and does not read it as a reference', () => {
    expect(parser.parse('\\{{env.A}} and {{env.B}}')).toEqual([
      { kind: TemplateTokenKind.literal, text: '{{' },
      { kind: TemplateTokenKind.literal, text: 'env.A}} and ' },
      { kind: TemplateTokenKind.environment, text: 'B' },
    ]);
  });

  it('leaves an expression it does not know as literal text', () => {
    expect(parser.parse('{{a + b}}')).toEqual([
      { kind: TemplateTokenKind.literal, text: '{{a + b}}' },
    ]);
  });

  it('returns no tokens for empty text', () => {
    expect(parser.parse('')).toEqual([]);
  });
});
