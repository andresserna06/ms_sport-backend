import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import {
  PermissionValidationClient,
  PermissionValidationRequest,
  PermissionValidationResponse,
} from '../ports/permission-validation.client.port';

@Injectable()
export class HttpPermissionValidationClient
  implements PermissionValidationClient
{
  private readonly logger = new Logger(HttpPermissionValidationClient.name);
  private readonly baseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = (
      this.configService.get<string>('MS_SECURITY') ?? 'http://localhost:8181'
    ).replace(/\/+$/, '');
  }

  async validate(
    authorizationHeader: string,
    request: PermissionValidationRequest,
  ): Promise<PermissionValidationResponse> {
    try {
      const response = await axios.post<PermissionValidationResponse>(
        `${this.baseUrl}/api/internal/security/permissions-validation`,
        request,
        {
          headers: { Authorization: authorizationHeader },
          timeout: 3000,
          validateStatus: () => true,
        },
      );

      if (response.status === 401) {
        throw new ApplicationException(
          ErrorCase.UNAUTHORIZED,
          'No autorizado',
        );
      }

      if (response.status >= 200 && response.status < 300) {
        const allowed = response.data?.allowed;
        if (typeof allowed !== 'boolean') {
          throw this.unavailable('respuesta inválida');
        }
        return { allowed };
      }

      throw this.unavailable(`estado ${response.status}`);
    } catch (error) {
      if (error instanceof ApplicationException) {
        throw error;
      }
      this.logger.warn(
        `No se pudo validar el permiso remoto ${request.method} ${request.url}: ${String(error)}`,
      );
      throw this.unavailable('error de comunicación');
    }
  }

  private unavailable(reason: string): ApplicationException {
    this.logger.warn(`Validación remota de permisos no disponible: ${reason}`);
    return new ApplicationException(
      ErrorCase.SERVICE_UNAVAILABLE,
      'El servicio de autorización no está disponible',
    );
  }
}
