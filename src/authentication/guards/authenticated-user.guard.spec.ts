import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';
import type { UnverifiedJwtClaimsReader } from '../services/unverified-jwt-claims.reader';
import { AuthenticatedUserGuard } from './authenticated-user.guard';

describe('AuthenticatedUserGuard', () => {
  const user = { id: 7, email: 'laura@example.com', name: 'Laura', roles: [] };

  const setup = (
    request: Partial<AuthenticatedRequest>,
    { isPublic = false } = {},
  ) => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(isPublic),
    } as unknown as Reflector;
    const claimsReader = { read: jest.fn().mockReturnValue(user) };
    const guard = new AuthenticatedUserGuard(
      reflector,
      claimsReader as unknown as UnverifiedJwtClaimsReader,
    );
    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { guard, claimsReader, context };
  };

  it('stores the user read from the Bearer token', () => {
    const request = { headers: { authorization: 'Bearer abc.def.ghi' } };
    const { guard, claimsReader, context } = setup(request);

    expect(guard.canActivate(context)).toBe(true);
    expect(claimsReader.read).toHaveBeenCalledWith('abc.def.ghi');
    expect((request as AuthenticatedRequest).authenticatedUser).toEqual(user);
  });

  it('accepts the Authorization header as an array', () => {
    const request = {
      headers: { authorization: ['Bearer abc.def.ghi'] },
    } as unknown as Partial<AuthenticatedRequest>;
    const { guard, claimsReader, context } = setup(request);

    expect(guard.canActivate(context)).toBe(true);
    expect(claimsReader.read).toHaveBeenCalledWith('abc.def.ghi');
  });

  it.each([
    ['missing', {}],
    ['empty', { authorization: '' }],
    ['without Bearer', { authorization: 'abc.def.ghi' }],
    ['Bearer only', { authorization: 'Bearer   ' }],
  ])('throws 401 when the header is %s', (_case, headers) => {
    const { guard, claimsReader, context } = setup({
      headers,
    } as Partial<AuthenticatedRequest>);

    let thrown: unknown;
    try {
      guard.canActivate(context);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ApplicationException);
    expect(thrown).toMatchObject({ errorCase: ErrorCase.UNAUTHORIZED });
    expect(claimsReader.read).not.toHaveBeenCalled();
  });

  it('refuses @Public() routes, where ms_security did not validate the token', () => {
    const { guard, claimsReader, context } = setup(
      { headers: { authorization: 'Bearer abc.def.ghi' } },
      { isPublic: true },
    );

    expect(() => guard.canActivate(context)).toThrow(/@Public\(\)/);
    expect(claimsReader.read).not.toHaveBeenCalled();
  });
});
