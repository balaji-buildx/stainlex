// The baseline SDK repository's public-API test that names a model type: the generated tests call
// methods but never name a model, so only a test like this one fails to compile when a model is renamed.

import Acme from 'acme';

const client = new Acme({
  apiKey: 'My API Key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
});

describe('the account model', () => {
  test('a created account is an Acme.Account', async () => {
    const account: Acme.Account = await client.accounts.create({ name: 'name' });
    expect(account).toBeDefined();
  });

  test('an account literal fits Acme.Account', () => {
    const account: Acme.Account = { id: 'id', name: 'name', nickname: null };
    expect(account.id).toBe('id');
  });
});
