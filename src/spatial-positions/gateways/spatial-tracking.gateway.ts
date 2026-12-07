import { forwardRef, Inject, Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { MatchPositionItemDto } from '../dtos/record-match-positions.dto';
import type { SpatialPositionResponseDto } from '../dtos/spatial-position-response.dto';
import { SpatialPositionsService } from '../services/spatial-positions.service';

interface JoinMatchPayload {
  matchId: number;
}

interface SendPositionPayload extends MatchPositionItemDto {
  matchId: number;
}

interface SendBatchPayload {
  matchId: number;
  positions: MatchPositionItemDto[];
}

@WebSocketGateway({
  namespace: '/tracking',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class SpatialTrackingGateway {
  private readonly logger = new Logger(SpatialTrackingGateway.name);

  @WebSocketServer()
  server?: Server;

  constructor(
    @Inject(forwardRef(() => SpatialPositionsService))
    private readonly spatialPositionsService: SpatialPositionsService,
  ) {}

  emitPositionUpdated(position: SpatialPositionResponseDto): void {
    this.server
      ?.to(this.roomName(position.matchId))
      .emit('position:updated', position);
  }

  emitPositionsUpdated(
    matchId: number,
    positions: SpatialPositionResponseDto[],
  ): void {
    this.server
      ?.to(this.roomName(matchId))
      .emit('positions:updated', { matchId, positions });

    for (const position of positions) {
      this.emitPositionUpdated(position);
    }
  }

  @SubscribeMessage('match:join')
  async handleJoinMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinMatchPayload,
  ) {
    const matchId = this.parseMatchId(payload?.matchId);
    const room = this.roomName(matchId);
    await client.join(room);
    this.logger.debug(`Client ${client.id} joined ${room}`);

    const board = await this.spatialPositionsService.getMatchBoard(matchId);
    client.emit('match:state', board);
    return { joined: room, matchId };
  }

  @SubscribeMessage('match:leave')
  async handleLeaveMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinMatchPayload,
  ) {
    const matchId = this.parseMatchId(payload?.matchId);
    const room = this.roomName(matchId);
    await client.leave(room);
    return { left: room, matchId };
  }

  @SubscribeMessage('position:send')
  async handleSendPosition(@MessageBody() payload: SendPositionPayload) {
    const matchId = this.parseMatchId(payload?.matchId);
    const saved = await this.spatialPositionsService.recordForMatch(matchId, {
      ballId: payload.ballId,
      playerId: payload.playerId,
      x: payload.x,
      y: payload.y,
      recordedAt: payload.recordedAt,
    });
    return saved;
  }

  @SubscribeMessage('positions:batch')
  async handleSendBatch(@MessageBody() payload: SendBatchPayload) {
    const matchId = this.parseMatchId(payload?.matchId);
    if (!Array.isArray(payload?.positions) || payload.positions.length === 0) {
      throw new WsException('Debe enviar al menos una posición en positions');
    }
    return this.spatialPositionsService.recordBatchForMatch(
      matchId,
      payload.positions,
    );
  }

  private parseMatchId(value: unknown): number {
    const matchId = Number(value);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      throw new WsException('matchId debe ser un entero positivo');
    }
    return matchId;
  }

  private roomName(matchId: number): string {
    return `match:${matchId}`;
  }
}
