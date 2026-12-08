import { Inject, Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import type { AuthenticatedSocketData } from '../../authentication/interfaces/authenticated-socket-data.interface';
import { createWsAuthenticationMiddleware } from '../../authentication/middlewares/ws-authentication.middleware';
import {
  TOKEN_VERIFIER,
  type TokenVerifier,
} from '../../authentication/ports/token-verifier.port';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import {
  buildValidationException,
  ValidationException,
} from '../../exception/validation.exception';
import type { MessageResponseDto } from '../dtos/message-response.dto';
import { SendMessageDto } from '../dtos/send-message.dto';
import { ChatService } from '../services/chat.service';

export type SendMessageAck =
  | { ok: true; message: MessageResponseDto }
  | { ok: false; errorCase: string; message: string };

type ChatSocket = Socket<
  Record<string, never>,
  Record<string, never>,
  Record<string, never>,
  AuthenticatedSocketData
>;

export const CHAT_NAMESPACE = '/chat';
export const MESSAGE_NEW_EVENT = 'message:new';

// HU-GH-01: real-time transport of the chat. Like a controller, it only
// receives the event, validates the payload and delegates to ChatService.
// Every connection is authenticated with the user's token against the
// permission GET /chat (see createWsAuthenticationMiddleware).
// No `cors` here: every gateway shares one Socket.IO server and Nest applies only
// the options of the first one declared (SpatialTrackingGateway). Access is
// protected by the token check on connection, not by CORS.
@WebSocketGateway({ namespace: CHAT_NAMESPACE })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server?: Server;

  constructor(
    @Inject(TOKEN_VERIFIER) private readonly tokenVerifier: TokenVerifier,
    private readonly chatService: ChatService,
  ) {}

  // With a namespace, Nest passes the Namespace (it also has `use`).
  afterInit(server: Pick<Server, 'use'>): void {
    server.use(
      createWsAuthenticationMiddleware(this.tokenVerifier, {
        url: CHAT_NAMESPACE,
        method: 'GET',
      }),
    );
  }

  // Each user joins its own room, so a message reaches all of its open tabs.
  async handleConnection(client: ChatSocket): Promise<void> {
    await client.join(this.userRoom(client.data.user.id));
  }

  @SubscribeMessage('message:send')
  async sendMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: unknown,
  ): Promise<SendMessageAck> {
    try {
      const dto = await this.toSendMessageDto(payload);
      const { message, participantIds } = await this.chatService.sendMessage(
        client.data.user,
        dto,
      );
      this.server
        ?.to(participantIds.map((userId) => this.userRoom(userId)))
        .emit(MESSAGE_NEW_EVENT, message);
      return { ok: true, message };
    } catch (error) {
      return this.toErrorAck(error);
    }
  }

  private async toSendMessageDto(payload: unknown): Promise<SendMessageDto> {
    if (typeof payload !== 'object' || payload === null) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'El mensaje no tiene un formato válido',
      );
    }
    const dto = plainToInstance(SendMessageDto, payload);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) throw buildValidationException(errors);
    return dto;
  }

  private toErrorAck(error: unknown): SendMessageAck {
    if (error instanceof ApplicationException) {
      return { ok: false, errorCase: error.errorCase, message: error.message };
    }
    if (error instanceof ValidationException) {
      return {
        ok: false,
        errorCase: ErrorCase.INVALID_OPERATION,
        message:
          Object.values(error.fields)[0] ??
          'El mensaje no tiene un formato válido',
      };
    }
    this.logger.error(
      `Unexpected error sending a chat message: ${String(error)}`,
    );
    return {
      ok: false,
      errorCase: 'INTERNAL_ERROR',
      message: 'No se pudo enviar el mensaje, intente más tarde',
    };
  }

  private userRoom(userId: number): string {
    return `user:${userId}`;
  }
}
