import { Inject, Injectable } from '@nestjs/common';
import {
  PERMISSION_VALIDATION_CLIENT,
  type PermissionValidationClient,
} from '../../authorization/ports/permission-validation.client.port';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import type {
  ProtectedResource,
  TokenVerifier,
} from '../ports/token-verifier.port';
import { UnverifiedJwtClaimsReader } from './unverified-jwt-claims.reader';

// Verifies the token with ms_security instead of a shared secret.
// The permissions-validation endpoint of ms_security is `.authenticated()`:
// it rejects (401) tokens with a wrong signature, expired or whose session was
// closed (logout). Only after that answer the claims are read.
@Injectable()
export class RemoteTokenVerifier implements TokenVerifier {
  constructor(
    @Inject(PERMISSION_VALIDATION_CLIENT)
    private readonly permissionValidationClient: PermissionValidationClient,
    private readonly claimsReader: UnverifiedJwtClaimsReader,
  ) {}

  async verify(
    token: string,
    resource: ProtectedResource,
  ): Promise<AuthenticatedUser> {
    const rawToken = token?.trim();
    if (!rawToken) {
      throw new ApplicationException(ErrorCase.UNAUTHORIZED, 'No autorizado');
    }

    const { allowed } = await this.permissionValidationClient.validate(
      `Bearer ${rawToken}`,
      resource,
    );
    if (!allowed) {
      throw new ApplicationException(
        ErrorCase.FORBIDDEN,
        'No tiene permiso para realizar esta acción',
      );
    }

    return this.claimsReader.read(rawToken);
  }
}
