/** The sections of a document whose entries are path items: `paths`, and `webhooks` in 3.1. */
export const pathItemSections: readonly string[] = ['paths', 'webhooks'];

/** The keys of a path item that hold an operation, one per HTTP method. */
export const pathItemMethods: readonly string[] = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
];
