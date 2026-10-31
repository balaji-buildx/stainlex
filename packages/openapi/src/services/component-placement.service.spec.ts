import { describe, expect, it } from 'vitest';

import { ComponentPlacementService } from './component-placement.service.js';
import { SpecDiagnosticService } from './spec-diagnostic.service.js';
import { SpecPointerService } from './spec-pointer.service.js';

const service = new ComponentPlacementService(
  new SpecPointerService(),
  new SpecDiagnosticService(),
);

describe('ComponentPlacementService', () => {
  it.each([
    [['paths', '/a', 'get', 'responses', '200', 'content', 'x', 'schema'], 'schemas'],
    [['components', 'schemas', 'Card', 'properties', 'brand'], 'schemas'],
    [['components', 'schemas', 'Card', 'properties', 'parameters'], 'schemas'],
    [['components', 'schemas', 'Card', 'allOf', '0'], 'schemas'],
    [['components', 'schemas', 'Card', 'items'], 'schemas'],
    [['paths', '/a', 'get', 'parameters', '0'], 'parameters'],
    [['paths', '/a', 'get', 'responses', 'default'], 'responses'],
    [['paths', '/a', 'get', 'responses', '200', 'headers', 'schema'], 'headers'],
    [['paths', '/a', 'get', 'responses', '200', 'content', 'x', 'examples', 'one'], 'examples'],
    [['paths', '/a', 'post', 'requestBody'], 'requestBodies'],
    [['components', 'requestBodies', 'Body'], 'requestBodies'],
    [['paths', '/a'], null],
    [['paths', '/a', 'get', 'callbacks', 'onEvent'], null],
    [['paths', '/a', 'get', 'responses', '200', 'links', 'next'], null],
  ])('places a $ref at %j in %s', (outputSegments, section) => {
    expect(service.toComponentSection(outputSegments)).toBe(section);
  });

  it('treats only /components/<section>/<name> as a section entry', () => {
    expect(service.isSectionEntry(['components', 'schemas', 'Card'])).toBe(true);
    expect(service.isSectionEntry(['components', 'schemas', 'Card', 'items'])).toBe(false);
    expect(service.isSectionEntry(['paths', '/a', 'get'])).toBe(false);
  });

  it('tells a JSON object from an array, a scalar and nothing', () => {
    expect(service.isJsonObject({ a: 1 })).toBe(true);
    expect(service.isJsonObject([1])).toBe(false);
    expect(service.isJsonObject(null)).toBe(false);
    expect(service.isJsonObject(undefined)).toBe(false);
  });
});
