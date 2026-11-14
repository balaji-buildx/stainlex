import type { ITestValueModule } from './interfaces/i-test-value-module.js';
import type { ITestValueParts } from './interfaces/i-test-value-parts.js';
import { FieldSelectionService } from './services/field-selection.service.js';
import { ObjectVariantService } from './services/object-variant.service.js';
import { PatternCharacterService } from './services/pattern-character.service.js';
import { PatternValueService } from './services/pattern-value.service.js';
import { ScalarMatchService } from './services/scalar-match.service.js';
import { ScalarValueService } from './services/scalar-value.service.js';
import { TestValueCandidateService } from './services/test-value-candidate.service.js';
import { TestValueDeriverService } from './services/test-value-deriver.service.js';
import { TestValueEntryService } from './services/test-value-entry.service.js';
import { TestValueFindingService } from './services/test-value-finding.service.js';
import { TestValueListService } from './services/test-value-list.service.js';
import { TestValueMatchService } from './services/test-value-match.service.js';
import { TestValueObjectService } from './services/test-value-object.service.js';
import { TestValueOmissionService } from './services/test-value-omission.service.js';
import { TestValueVariantService } from './services/test-value-variant.service.js';

/**
 * Wires the test-value deriver for one target (F35, task 474): the same rules for every target,
 * with the target's name in their exception text. Each target's own module calls it once, and reads
 * its types through the `ITestValueTypeReader` it puts in each context.
 *
 * @param target - the target's name, which the deriver's exception text names.
 * @returns the deriver, and the parts it runs.
 * @remarks
 * Exported beside `createWriterKitModule` because the target modules are built before the
 * composition root builds that one (they are its `writers`), so the deriver cannot ride in it
 * (code-conventions amendment of 2026-11-14, task 474).
 */
export function createTestValueModule(target: string): ITestValueModule {
  const patternValueService = new PatternValueService(new PatternCharacterService());
  const scalarValueService = new ScalarValueService(patternValueService, target);
  const testValueFindingService = new TestValueFindingService(target);
  const testValueOmissionService = new TestValueOmissionService();
  const testValueMatchService = new TestValueMatchService(
    new ScalarMatchService(patternValueService),
  );
  const parts: ITestValueParts = {
    scalarValueService,
    testValueFindingService,
    fieldSelectionService: new FieldSelectionService(),
    objectVariantService: new ObjectVariantService(),
    testValueEntryService: new TestValueEntryService(testValueFindingService),
    testValueVariantService: new TestValueVariantService(
      testValueMatchService,
      new TestValueCandidateService(scalarValueService),
      testValueOmissionService,
    ),
    testValueMatchService,
    testValueOmissionService,
  };
  const testValueDeriverService = new TestValueDeriverService(
    parts,
    new TestValueObjectService(parts),
    new TestValueListService(parts),
  );
  return { parts, testValueDeriverService };
}
