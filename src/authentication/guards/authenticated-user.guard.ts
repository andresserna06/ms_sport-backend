import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../authorization/decorators/public.decorator';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';
import { UnverifiedJwtClaimsReader } from '../services/unverified-jwt-claims.reader';
import { extractBearerToken } from '../utils/bearer-token';

// Identifies the user of an HTTP request and stores it in the request, so
// @CurrentUser() can read it. Use it with @UseGuards(AuthenticatedUserGuard).
//
// It does not call ms_security again: the global RemotePermissionGuard runs
// first and already validated the token and the permission. That is why this
// guard refuses @Public() routes, where nobody validated the token.
@Injectable()
export class AuthenticatedUserGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly claimsReader: UnverifiedJwtClaimsReader,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      throw new Error(
        'AuthenticatedUserGuard cannot be used on @Public() routes: ms_security does not validate their token',
      );
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      throw new ApplicationException(ErrorCase.UNAUTHORIZED, 'No autorizado');
    }
    request.authenticatedUser = this.claimsReader.read(token);
    return true;
  }
}
