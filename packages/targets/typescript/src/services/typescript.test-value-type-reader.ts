import type { IModelDefinition, IModelTypeReference, IPropertyModel } from '@stainlex/sdk-model';
import type {
  IComposedTypeSource,
  IScalarComposition,
  ITestValueTypeReader,
} from '@stainlex/writer-kit';

import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ComposedTypeService } from './composed-type.service.js';
import type { TypePositionService } from './type-position.service.js';

/**
 * Reads TypeScript's types at one type position for the writer-kit test-value deriver
 * (`ITestValueTypeReader`, task 473): a model's params model or Param form in a request position,
 * the fields each side of the wire writes, and what a composition of scalars is.
 *
 * @remarks
 * Every answer is the one the TypeScript type writers give (`TypePositionService`,
 * `ComposedTypeService`), so a test value fills a model as the SDK declares it. The reader holds the
 * scope it reads, and `resolveFieldReader` gives a reader of the scope a model's fields are written in.
 */
export class TypeScriptTestValueTypeReader implements ITestValueTypeReader {
  /**
   * @param typePositionService - names models and decides the scope of their fields.
   * @param composedTypeService - decides what a composition of scalars is.
   * @param typeScope - the position this reader reads.
   */
  constructor(
    private readonly typePositionService: TypePositionService,
    private readonly composedTypeService: ComposedTypeService,
    private readonly typeScope: ITypeScope,
  ) {}

  /** {@inheritDoc ITestValueTypeReader.resolveModelName} */
  resolveModelName(name: string): string {
    return this.typePositionService.resolveModelName(name, this.typeScope);
  }

  /** {@inheritDoc ITestValueTypeReader.findDefinition} */
  findDefinition(name: string): IModelDefinition | undefined {
    return this.typeScope.definitions.get(name);
  }

  /** {@inheritDoc ITestValueTypeReader.resolveFieldReader} */
  resolveFieldReader(name: string): ITestValueTypeReader {
    return new TypeScriptTestValueTypeReader(
      this.typePositionService,
      this.composedTypeService,
      this.typePositionService.resolveFieldScope(name, this.typeScope),
    );
  }

  /** {@inheritDoc ITestValueTypeReader.isPropertyWritten} */
  isPropertyWritten(property: IPropertyModel): boolean {
    return this.typePositionService.isPropertyWritten(property, this.typeScope);
  }

  /** {@inheritDoc ITestValueTypeReader.resolveComposedModels} */
  resolveComposedModels(composedModels: readonly IModelTypeReference[]): IModelTypeReference[] {
    return this.typePositionService.resolveComposedModels(composedModels, this.typeScope);
  }

  /** {@inheritDoc ITestValueTypeReader.resolveScalarComposition} */
  resolveScalarComposition(source: IComposedTypeSource): IScalarComposition | null {
    return this.composedTypeService.resolveScalarComposition(source, this.typeScope);
  }
}
