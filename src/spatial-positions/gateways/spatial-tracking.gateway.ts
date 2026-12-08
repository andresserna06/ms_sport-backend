import { forwardRef, Inject, Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { MatchStatus } from '../../matches/entities/match.entity';
import type { MatchBoardResponseDto } from '../dtos/match-board-response.dto';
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

const SIMULATORS_ROOM = 'simulators';

@WebSocketGateway({
  namespace: '/tracking',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class SpatialTrackingGateway implements OnGatewayDisconnect {
  private readonly logger = new Logger(SpatialTrackingGateway.name);
  private readonly watchedMatches = new Map<number, Set<string>>();

  @WebSocketServer()
  server?: Server;

  constructor(
    @Inject(forwardRef(() => SpatialPositionsService))
    private readonly spatialPositionsService: SpatialPositionsService,
  ) {}

  handleDisconnect(client: Socket): void {
    for (const [matchId, clients] of this.watchedMatches.entries()) {
      if (clients.delete(client.id) && clients.size === 0) {
        this.watchedMatches.delete(matchId);
        this.server?.to(SIMULATORS_ROOM).emit('simulation:stop', { matchId });
      }
    }
  }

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

  @SubscribeMessage('simulator:register') // escucha el mensaje
  async handleRegisterSimulator(@ConnectedSocket() client: Socket) {
    await client.join(SIMULATORS_ROOM); // lo ingresa al grupo de simuladores
    this.logger.debug(`Simulator ${client.id} registered`);

    for (const matchId of this.watchedMatches.keys()) {
      const board = await this.spatialPositionsService.getMatchBoard(matchId);
      if (board.match.status === MatchStatus.IN_PROGRESS) {
        client.emit('simulation:start', board);
      }
    }

    return { registered: true };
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

    let viewers = this.watchedMatches.get(matchId);
    if (!viewers) {
      viewers = new Set<string>();
      this.watchedMatches.set(matchId, viewers);
    }
    viewers.add(client.id);

    const board: MatchBoardResponseDto =
      await this.spatialPositionsService.getMatchBoard(matchId);
    client.emit('match:state', board);

    if (board.match.status === MatchStatus.IN_PROGRESS) {
      this.server?.to(SIMULATORS_ROOM).emit('simulation:start', board);
    }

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

    const viewers = this.watchedMatches.get(matchId);
    if (viewers && viewers.delete(client.id) && viewers.size === 0) {
      this.watchedMatches.delete(matchId);
      this.server?.to(SIMULATORS_ROOM).emit('simulation:stop', { matchId });
    }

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
