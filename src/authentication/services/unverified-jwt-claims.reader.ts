import { Injectable } from '@nestjs/common';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

interface MsSecurityJwtPayload {
  sub?: unknown;
  email?: unknown;
  name?: unknown;
  roles?: unknown;
  exp?: unknown;
}

// Reads the claims of a JWT issued by ms_security WITHOUT checking its
// signature. ms_sports does not hold the signing secret: the token must be
// validated by ms_security first (RemotePermissionGuard for HTTP,
// RemoteTokenVerifier for WebSockets). This class only extracts who the user is.
@Injectable()
export class UnverifiedJwtClaimsReader {
  read(token: string): AuthenticatedUser {
    const payload = this.decodePayload(token);

    const id = Number(payload.sub);
    if (typeof payload.sub !== 'string' || !Number.isInteger(id) || id <= 0) {
      throw this.unauthorized();
    }

    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      throw this.unauthorized();
    }

    return {
      id,
      email: typeof payload.email === 'string' ? payload.email : '',
      name: typeof payload.name === 'string' ? payload.name : '',
      roles: Array.isArray(payload.roles)
        ? payload.roles.filter(
            (role): role is string => typeof role === 'string',
          )
        : [],
    };
  }

  private decodePayload(token: string): MsSecurityJwtPayload {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) {
      throw this.unauthorized();
    }
    let payload: unknown;
    try {
      payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch {
      throw this.unauthorized();
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw this.unauthorized();
    }
    return payload as MsSecurityJwtPayload;
  }

  private unauthorized(): ApplicationException {
    return new ApplicationException(ErrorCase.UNAUTHORIZED, 'No autorizado');
  }
}
