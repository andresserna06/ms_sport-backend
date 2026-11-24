import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { HttpPermissionValidationClient } from './http-permission-validation.client';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('HttpPermissionValidationClient', () => {
  const config = {
    get: jest.fn().mockReturnValue('http://localhost:8181/'),
  } as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('posts validation request with authorization header', async () => {
    mockedAxios.post.mockResolvedValue({
      status: 200,
      data: { allowed: true },
    } as any);
    const client = new HttpPermissionValidationClient(config);

    await expect(
      client.validate('Bearer token', { url: '/sports/{id}', method: 'GET' }),
    ).resolves.toEqual({ allowed: true });

    expect(mockedAxios.post).toHaveBeenCalledWith(
      'http://localhost:8181/api/internal/security/permissions-validation',
      { url: '/sports/{id}', method: 'GET' },
      {
        headers: { Authorization: 'Bearer token' },
        timeout: 3000,
        validateStatus: expect.any(Function),
      },
    );
  });

  it('maps remote 401 to UNAUTHORIZED', async () => {
    mockedAxios.post.mockResolvedValue({ status: 401, data: {} } as any);
    const client = new HttpPermissionValidationClient(config);

    await expect(
      client.validate('Bearer token', { url: '/sports', method: 'POST' }),
    ).rejects.toMatchObject({ errorCase: ErrorCase.UNAUTHORIZED });
  });

  it('fails closed on invalid response body', async () => {
    mockedAxios.post.mockResolvedValue({ status: 200, data: {} } as any);
    const client = new HttpPermissionValidationClient(config);

    await expect(
      client.validate('Bearer token', { url: '/sports', method: 'POST' }),
    ).rejects.toMatchObject({ errorCase: ErrorCase.SERVICE_UNAVAILABLE });
  });

  it('fails closed on network errors', async () => {
    mockedAxios.post.mockRejectedValue(new Error('network'));
    const client = new HttpPermissionValidationClient(config);

    await expect(
      client.validate('Bearer token', { url: '/sports', method: 'POST' }),
    ).rejects.toBeInstanceOf(ApplicationException);
  });
});
