import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  PERMISSION_VALIDATION_CLIENT,
  type PermissionValidationClient,
} from '../ports/permission-validation.client.port';

@Injectable()
export class RemotePermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(PERMISSION_VALIDATION_CLIENT)
    private readonly permissionValidationClient: PermissionValidationClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const contextType =
      typeof context.getType === 'function' ? context.getType() : 'http';
    if (contextType !== 'http') {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    if (request.method.toUpperCase() === 'OPTIONS') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    const authorizationHeader = this.getAuthorizationHeader(request);
    const url = this.getCanonicalUrl(request);
    const method = this.getMethod(request);

    const { allowed } = await this.permissionValidationClient.validate(
      authorizationHeader,
      { url, method },
    );

    if (!allowed) {
      throw new ApplicationException(
        ErrorCase.FORBIDDEN,
        'No tiene permiso para realizar esta acción',
      );
    }

    return true;
  }

  private getAuthorizationHeader(request: Request): string {
    const header = request.headers.authorization;
    const value = Array.isArray(header) ? header[0] : header;
    if (!value?.trim()) {
      throw new ApplicationException(
        ErrorCase.UNAUTHORIZED,
        'No autorizado',
      );
    }
    return value;
  }

  private getCanonicalUrl(request: Request): string {
    const route = request.route as { path?: string | string[] } | undefined;
    const routePath = Array.isArray(route?.path) ? route?.path[0] : route?.path;
    const baseUrl = request.baseUrl ?? '';
    const rawPath = `${baseUrl}${routePath && routePath !== '/' ? routePath : ''}`;
    const path = rawPath || '/';
    return path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
  }

  private getMethod(request: Request): string {
    return request.method.toUpperCase();
  }
}
