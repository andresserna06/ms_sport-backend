import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

// Exported only to be unit tested; use the @CurrentUser() decorator.
// A missing user means the handler is not protected with
// @UseGuards(AuthenticatedUserGuard): a programming error (500), not a client
// error, the same as using the guard on a @Public() route.
export function currentUserFactory(
  _data: unknown,
  context: ExecutionContext,
): AuthenticatedUser {
  const user = context
    .switchToHttp()
    .getRequest<AuthenticatedRequest>().authenticatedUser;
  if (!user) {
    throw new Error(
      '@CurrentUser() requires @UseGuards(AuthenticatedUserGuard) on the handler or controller',
    );
  }
  return user;
}

// Returns the user identified by AuthenticatedUserGuard.
//
// Usage: @UseGuards(AuthenticatedUserGuard) on the controller and
//        @CurrentUser() user: AuthenticatedUser in the handler.
export const CurrentUser = createParamDecorator(currentUserFactory);
