import { SpecPointerService } from '@stainlex/openapi';
import {
  type IMethodModel,
  type IModelDefinition,
  type IResourceModel,
  type ISdkModel,
  type IWebhookUnwrapMethodModel,
  ModelNamingService,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { TypeScriptNamingService } from '@stainlex/target-typescript';
import { describe, expect, it } from 'vitest';

import { createArtefactsModule } from '../artefacts.module.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';

const acmeFixture = await loadAcmeFixture();

const [acmeAccounts] = acmeFixture.model.resources;
const acmeAccountModel = acmeFixture.model.models[0];
const acmeRetrieve = acmeAccounts?.methods.find(({ name }) => name === 'retrieve');
if (acmeAccounts === undefined || acmeAccountModel === undefined || acmeRetrieve === undefined) {
  throw new Error('the acme fixture lost its accounts resource');
}

/** The resource every case starts from: acme's `accounts`, renamed `models`, `retrieve` rebound. */
const modelsResource: IResourceModel = {
  ...acmeAccounts,
  name: 'models',
  methods: [{ ...acmeRetrieve, path: '/v1/models/{model_id}' }],
};

/**
 * Builds a model whose only resource is the given one.
 *
 * @param resource - the resource.
 * @param models - the declared models.
 */
function modelWith(
  resource: IResourceModel,
  models: readonly IModelDefinition[] = acmeFixture.model.models,
): ISdkModel {
  return { ...acmeFixture.model, resources: [resource], models };
}

const { apiMdFileService } = createArtefactsModule(
  new TypeScriptNamingService(new ModelNamingService()),
  new SpecPointerService(),
);

describe('ApiMdFileService', () => {
  it('models lists retrieve with get /v1/models/{model_id}', () => {
    const { content, path } = apiMdFileService.build(modelWith(modelsResource));

    expect(path).toBe('api.md');
    expect(content).toContain(
      '- <code title="get /v1/models/{model_id}">client.models.<a href="./src/resources/models.ts">retrieve</a>(accountID) -> Account</code>',
    );
  });

  it('a document: false method is absent', () => {
    const hidden: IMethodModel = { ...acmeRetrieve, name: 'secret', isDocumented: false };
    const { content } = apiMdFileService.build(
      modelWith({ ...modelsResource, methods: [...modelsResource.methods, hidden] }),
    );

    expect(content).toContain('retrieve</a>');
    expect(content).not.toContain('secret');
  });

  it('a document: false resource is absent', () => {
    const { content } = apiMdFileService.build(
      modelWith({ ...modelsResource, isDocumented: false }),
    );

    expect(content).not.toContain('client.models.');
    expect(content).not.toContain('# Models');
  });

  it('the type list precedes the method list', () => {
    const { content } = apiMdFileService.build(modelWith(modelsResource));

    expect(content.indexOf('Types:')).toBeGreaterThan(-1);
    expect(content.indexOf('Types:')).toBeLessThan(content.indexOf('Methods:'));
  });

  it('Types lists both sides of a model with a params counterpart', () => {
    const resourcePath = ['models'];
    const params: IModelDefinition = { ...acmeAccountModel, name: 'AccountParam', resourcePath };
    const both: IModelDefinition = {
      ...acmeAccountModel,
      resourcePath,
      paramsModelName: 'AccountParam',
    };
    const { content } = apiMdFileService.build(modelWith(modelsResource, [both, params]));

    expect(content).toContain('<a href="./src/resources/models.ts">Account</a>');
    expect(content).toContain('<a href="./src/resources/models.ts">AccountParam</a>');
  });

  it('nests a sub-resource one heading deeper, in its own file', () => {
    const cards: IResourceModel = { ...modelsResource, name: 'cards', subresources: [] };
    const { content } = apiMdFileService.build(
      modelWith({ ...modelsResource, subresources: [cards] }),
    );

    expect(content).toContain('\n# Models\n');
    expect(content).toContain('\n## Cards\n');
    expect(content).toContain('client.models.cards.<a href="./src/resources/models/cards.ts">');
  });

  it('lists a written webhook method with its event type', () => {
    const unwrap: IWebhookUnwrapMethodModel = {
      name: 'unwrap',
      event: {
        kind: TypeReferenceKind.model,
        name: 'Account',
        isNullable: false,
        isEmptyObject: false,
      },
      discriminator: null,
      key: null,
      description: null,
      summary: null,
      deprecation: null,
      excludedTargets: [],
      configKeyPath: 'resources.models.methods.unwrap',
      eventSpecPointers: [],
    };
    const { content } = apiMdFileService.build(
      modelWith({ ...modelsResource, methods: [], webhookUnwrapMethods: [unwrap] }),
    );

    expect(content).toContain('ModelsUnwrapEvent</a></code>');
    expect(content).toContain(
      '- <code>client.models.<a href="./src/resources/models.ts">unwrap</a>(body) -> ModelsUnwrapEvent</code>',
    );
  });
});
