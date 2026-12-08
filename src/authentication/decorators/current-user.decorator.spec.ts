import type { ExecutionContext } from '@nestjs/common';
import { ApplicationException } from '../../exception/application.exception';
import { currentUserFactory } from './current-user.decorator';

describe('currentUserFactory', () => {
  const createContext = (request: object) =>
    ({
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  it('returns the user stored by AuthenticatedUserGuard', () => {
    const user = {
      id: 7,
      email: 'laura@example.com',
      name: 'Laura',
      roles: [],
    };

    expect(
      currentUserFactory(undefined, createContext({ authenticatedUser: user })),
    ).toBe(user);
  });

  it('fails as a programming error (500) when the handler is not protected by the guard', () => {
    let thrown: unknown;
    try {
      currentUserFactory(undefined, createContext({}));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(ApplicationException);
    expect((thrown as Error).message).toMatch(/AuthenticatedUserGuard/);
  });
});
