import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import type {
  ChatUserDirectory,
  ChatUserSummary,
} from '../ports/chat-user-directory.port';

interface SecurityUserSummaryResponse {
  id?: unknown;
  name?: unknown;
  email?: unknown;
  active?: unknown;
  photo?: unknown;
}

// Reads users from ms_security:
// - GET /api/users/by-email?email=
// - GET /api/users/summaries?ids=1,2,3
@Injectable()
export class HttpChatUserDirectoryClient implements ChatUserDirectory {
  private readonly logger = new Logger(HttpChatUserDirectoryClient.name);
  private readonly baseUrl: string;

  constructor(configService: ConfigService) {
    this.baseUrl = (
      configService.get<string>('MS_SECURITY') ?? 'http://localhost:8181'
    ).replace(/\/+$/, '');
  }

  async findByEmail(
    email: string,
    authorizationHeader: string,
  ): Promise<ChatUserSummary | null> {
    try {
      const response = await axios.get<SecurityUserSummaryResponse>(
        `${this.baseUrl}/api/users/by-email`,
        {
          params: { email },
          headers: { Authorization: authorizationHeader },
          timeout: 3000,
          validateStatus: () => true,
        },
      );
      if (response.status === 404) return null;
      if (response.status >= 200 && response.status < 300) {
        const user = this.toSummary(response.data);
        if (user) return user;
      }
      this.logger.warn(
        `Unexpected answer from ms_security looking up a user by e-mail: status ${response.status}`,
      );
    } catch (error) {
      this.logger.warn(
        `Could not look up a user by e-mail in ms_security: ${String(error)}`,
      );
    }
    throw new ApplicationException(
      ErrorCase.SERVICE_UNAVAILABLE,
      'No se pudo consultar el destinatario, intente más tarde',
    );
  }

  async findByIds(
    ids: number[],
    authorizationHeader: string,
  ): Promise<ChatUserSummary[]> {
    if (ids.length === 0) return [];
    try {
      const response = await axios.get<SecurityUserSummaryResponse[]>(
        `${this.baseUrl}/api/users/summaries`,
        {
          params: { ids: ids.join(',') },
          headers: { Authorization: authorizationHeader },
          timeout: 3000,
          validateStatus: () => true,
        },
      );
      if (
        response.status >= 200 &&
        response.status < 300 &&
        Array.isArray(response.data)
      ) {
        return response.data
          .map((item) => this.toSummary(item))
          .filter((user): user is ChatUserSummary => user !== null);
      }
      this.logger.warn(
        `Unexpected answer from ms_security reading user summaries: status ${response.status}`,
      );
    } catch (error) {
      this.logger.warn(
        `Could not read user summaries from ms_security: ${String(error)}`,
      );
    }
    return [];
  }

  private toSummary(
    data: SecurityUserSummaryResponse | null | undefined,
  ): ChatUserSummary | null {
    const id = Number(data?.id);
    if (!data || !Number.isInteger(id) || id <= 0) return null;
    return {
      id,
      name: typeof data.name === 'string' ? data.name : '',
      email: typeof data.email === 'string' ? data.email : '',
      active: data.active === true,
      photo:
        typeof data.photo === 'string' && data.photo.trim() ? data.photo : null,
    };
  }
}
