import { Reflector } from '@nestjs/core';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { RemotePermissionGuard } from './remote-permission.guard';

describe('RemotePermissionGuard', () => {
  const createContext = (request: any, isPublic = false) => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(isPublic),
    } as unknown as Reflector;
    const client = { validate: jest.fn() };
    const guard = new RemotePermissionGuard(reflector, client as any);
    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;
    return { guard, client, context };
  };

  it('allows public routes', async () => {
    const { guard, client, context } = createContext({}, true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(client.validate).not.toHaveBeenCalled();
  });

  it('throws 401 when authorization header is missing', async () => {
    const { guard, context } = createContext({
      headers: {},
      method: 'GET',
      baseUrl: '',
      route: { path: '/sports' },
    });
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      errorCase: ErrorCase.UNAUTHORIZED,
    });
  });

  it('validates canonical route and allows when remote returns allowed', async () => {
    const request = {
      headers: { authorization: 'Bearer token' },
      method: 'GET',
      baseUrl: '/sports',
      route: { path: '/:id/subsports' },
    };
    const { guard, client, context } = createContext(request);
    client.validate.mockResolvedValue({ allowed: true });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(client.validate).toHaveBeenCalledWith('Bearer token', {
      url: '/sports/{id}/subsports',
      method: 'GET',
    });
  });

  it('throws 403 when remote denies permission', async () => {
    const request = {
      headers: { authorization: 'Bearer token' },
      method: 'DELETE',
      baseUrl: '/sports',
      route: { path: '/:id' },
    };
    const { guard, client, context } = createContext(request);
    client.validate.mockResolvedValue({ allowed: false });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      errorCase: ErrorCase.FORBIDDEN,
    });
  });

  it('propagates service unavailable errors', async () => {
    const request = {
      headers: { authorization: 'Bearer token' },
      method: 'POST',
      baseUrl: '/sports',
      route: { path: '/' },
    };
    const { guard, client, context } = createContext(request);
    client.validate.mockRejectedValue(
      new ApplicationException(ErrorCase.SERVICE_UNAVAILABLE, 'down'),
    );

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      errorCase: ErrorCase.SERVICE_UNAVAILABLE,
    });
  });
});
