import {
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';

import { AwsSdkS3ObjectClient } from './aws-sdk.s3-object-client.js';

const accessDenied = new S3ServiceException({
  name: 'AccessDenied',
  $fault: 'client',
  $metadata: { httpStatusCode: 403 },
  message: 'Access Denied',
});

describe('AwsSdkS3ObjectClient', () => {
  it('reads a NoSuchKey answer as a missing object and rethrows a 403', async () => {
    const sdk = new S3Client({ region: 'eu-west-2' });
    const send = vi.spyOn(sdk, 'send');
    const client = new AwsSdkS3ObjectClient(sdk);

    send.mockRejectedValueOnce(new NoSuchKey({ message: 'missing', $metadata: {} }));
    expect(await client.getObject('bucket', 'state.json')).toBeNull();

    send.mockRejectedValueOnce(accessDenied);
    await expect(client.getObject('bucket', 'state.json')).rejects.toThrow('Access Denied');
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(GetObjectCommand);
  });

  it('lists every page of a prefix', async () => {
    const sdk = new S3Client({ region: 'eu-west-2' });
    const send = vi
      .spyOn(sdk, 'send')
      .mockResolvedValueOnce({
        $metadata: {},
        Contents: [{ Key: 'a' }],
        NextContinuationToken: 'next',
      } as never)
      .mockResolvedValueOnce({ $metadata: {}, Contents: [{ Key: 'b' }] } as never);

    const keys = await new AwsSdkS3ObjectClient(sdk).listKeys('bucket', 'reports/');

    expect(keys).toEqual(['a', 'b']);
    expect(send.mock.calls[1]?.[0]).toBeInstanceOf(ListObjectsV2Command);
  });
});
