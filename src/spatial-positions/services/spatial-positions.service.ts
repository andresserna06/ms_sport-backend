import { forwardRef, Inject, Injectable, Optional } from '@nestjs/common';
import {
  toApplicationException,
  type PersistenceMessages,
} from '../../common/persistence/database-errors';
import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { BallsService } from '../../balls/services/balls.service';
import { MatchStatus } from '../../matches/entities/match.entity';
import { MatchesService } from '../../matches/matches.service';
import { CreateSpatialPositionDto } from '../dtos/create-spatial-position.dto';
import { ListMatchPositionsQueryDto } from '../dtos/list-match-positions-query.dto';
import { MatchBoardResponseDto } from '../dtos/match-board-response.dto';
import {
  MatchPositionItemDto,
  RecordMatchPositionsDto,
} from '../dtos/record-match-positions.dto';
import { SpatialPositionResponseDto } from '../dtos/spatial-position-response.dto';
import { UpdateSpatialPositionDto } from '../dtos/update-spatial-position.dto';
import {
  SpatialPosition,
  SpatialTargetType,
} from '../entities/spatial-position.entity';
import { SpatialTrackingGateway } from '../gateways/spatial-tracking.gateway';
import { SpatialPositionMapper } from '../mappers/spatial-position.mapper';
import {
  SPATIAL_POSITIONS_REPOSITORY,
  type SpatialPositionRepository,
} from '../repositories/spatial-position.repository';

const MESSAGES: PersistenceMessages = {
  singular: 'la posición espacial',
  duplicate: 'Ya existe la posición espacial con esos datos',
  references: {
    FK_spatial_positions_match: 'el partido',
    FK_spatial_positions_ball: 'la pelota',
    FK_spatial_positions_player: 'el jugador',
  },
};

@Injectable()
export class SpatialPositionsService {
  constructor(
    @Inject(SPATIAL_POSITIONS_REPOSITORY)
    private readonly repository: SpatialPositionRepository,
    private readonly mapper: SpatialPositionMapper,
    private readonly ballsService: BallsService,
    private readonly matchesService: MatchesService,
    @Optional()
    @Inject(forwardRef(() => SpatialTrackingGateway))
    private readonly gateway?: SpatialTrackingGateway,
  ) {}

  async create(
    dto: CreateSpatialPositionDto,
  ): Promise<SpatialPositionResponseDto> {
    const matchId = await this.validatePositionTarget(
      dto.matchId,
      dto.ballId,
      dto.playerId,
    );
    const saved = await this.save(this.mapper.toEntity(dto, matchId));
    const response = this.mapper.toResponseDto(saved);
    this.gateway?.emitPositionUpdated(response);
    return response;
  }

  async recordForMatch(
    matchId: number,
    dto: RecordMatchPositionsDto,
  ): Promise<SpatialPositionResponseDto | SpatialPositionResponseDto[]> {
    if (dto.positions && dto.positions.length > 0) {
      return this.recordBatchForMatch(matchId, dto.positions);
    }

    if (dto.x === undefined || dto.y === undefined) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'Debe enviar las coordenadas x e y o el arreglo positions',
      );
    }

    return this.create({
      matchId,
      ballId: dto.ballId,
      playerId: dto.playerId,
      x: dto.x,
      y: dto.y,
      recordedAt: dto.recordedAt,
    });
  }

  async recordBatchForMatch(
    matchId: number,
    items: MatchPositionItemDto[],
  ): Promise<SpatialPositionResponseDto[]> {
    await this.assertMatchInProgress(matchId);

    const validatedBallIds = new Set<number>();
    const validatedPlayerIds = new Set<number>();
    const entities: SpatialPosition[] = [];

    for (const item of items) {
      await this.assertTargetBelongsToMatch(
        matchId,
        item.ballId,
        item.playerId,
        validatedBallIds,
        validatedPlayerIds,
      );
      entities.push(
        this.mapper.toEntity(
          {
            matchId,
            ballId: item.ballId,
            playerId: item.playerId,
            x: item.x,
            y: item.y,
            recordedAt: item.recordedAt,
          },
          matchId,
        ),
      );
    }

    const saved = await this.saveMany(entities);
    const responses = this.mapper.toResponseDtoList(saved);
    this.gateway?.emitPositionsUpdated(matchId, responses);
    return responses;
  }

  async getMatchBoard(matchId: number): Promise<MatchBoardResponseDto> {
    const context = await this.repository.findMatchBoardContext(matchId);
    if (!context) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe el partido con id ${matchId}`,
      );
    }

    const latestPositions = await this.repository.findLatestByMatchId(matchId);
    const latestByPlayer = new Map<number, SpatialPosition>();
    let latestBall: SpatialPosition | undefined;

    for (const pos of latestPositions) {
      if (pos.targetType === SpatialTargetType.BALL || pos.playerId == null) {
        if (!latestBall && pos.ballId === context.ball?.id) {
          latestBall = pos;
        }
      } else if (!latestByPlayer.has(pos.playerId)) {
        latestByPlayer.set(pos.playerId, pos);
      }
    }

    return {
      match: context.match,
      ball: context.ball
        ? {
            ...context.ball,
            x: latestBall?.x ?? null,
            y: latestBall?.y ?? null,
            recordedAt: latestBall?.recordedAt.toISOString() ?? null,
          }
        : null,
      players: context.players.map((player) => {
        const latest = latestByPlayer.get(player.id);
        return {
          ...player,
          x: latest?.x ?? null,
          y: latest?.y ?? null,
          recordedAt: latest?.recordedAt.toISOString() ?? null,
        };
      }),
    };
  }

  async findByMatch(
    matchId: number,
    query: ListMatchPositionsQueryDto = {},
  ): Promise<SpatialPositionResponseDto[]> {
    await this.matchesService.findOne(matchId);
    const rows = query.latest
      ? await this.repository.findLatestByMatchId(matchId)
      : await this.repository.findByMatchId(matchId, {
          playerId: query.playerId,
          ballId: query.ballId,
        });
    return this.mapper.toResponseDtoList(rows);
  }

  async findAll(): Promise<SpatialPositionResponseDto[]> {
    return this.mapper.toResponseDtoList(await this.repository.findAll());
  }

  async findOne(id: number): Promise<SpatialPositionResponseDto> {
    return this.mapper.toResponseDto(await this.getOrFail(id));
  }

  async update(
    id: number,
    dto: UpdateSpatialPositionDto,
  ): Promise<SpatialPositionResponseDto> {
    const entity = await this.getOrFail(id);
    const matchId = await this.validatePositionTarget(
      dto.matchId ?? entity.matchId,
      dto.ballId,
      dto.playerId,
    );
    const saved = await this.save(
      this.mapper.replaceEntity(entity, dto, matchId),
    );
    const response = this.mapper.toResponseDto(saved);
    this.gateway?.emitPositionUpdated(response);
    return response;
  }

  async remove(id: number): Promise<void> {
    const entity = await this.getOrFail(id);
    try {
      await this.repository.remove(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private async validatePositionTarget(
    rawMatchId?: number,
    ballId?: number,
    playerId?: number,
  ): Promise<number> {
    if (ballId == null && playerId == null) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'Debe indicar el jugador o la pelota de la posición espacial',
      );
    }

    let matchId = rawMatchId;
    let resolvedBallMatchId: number | undefined;

    if (ballId != null) {
      const ball = await this.ballsService.findOne(ballId);
      resolvedBallMatchId = ball.matchId;
      matchId = matchId ?? ball.matchId;
    }

    if (matchId == null) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'Debe indicar el partido de la posición espacial',
      );
    }

    await this.assertMatchInProgress(matchId);

    if (resolvedBallMatchId !== undefined && resolvedBallMatchId !== matchId) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `La pelota ${ballId} no pertenece al partido ${matchId}`,
      );
    }

    if (playerId != null) {
      const belongs = await this.repository.isPlayerInMatchTeams(
        matchId,
        playerId,
      );
      if (!belongs) {
        throw new ApplicationException(
          ErrorCase.INVALID_STATE,
          `El jugador ${playerId} no participa en el partido ${matchId}`,
        );
      }
    }

    return matchId;
  }

  private async assertTargetBelongsToMatch(
    matchId: number,
    ballId: number | undefined,
    playerId: number | undefined,
    validatedBallIds: Set<number>,
    validatedPlayerIds: Set<number>,
  ): Promise<void> {
    if (ballId == null && playerId == null) {
      throw new ApplicationException(
        ErrorCase.INVALID_OPERATION,
        'Cada posición debe indicar un jugador o una pelota',
      );
    }

    if (ballId != null && !validatedBallIds.has(ballId)) {
      const ball = await this.ballsService.findOne(ballId);
      if (ball.matchId !== matchId) {
        throw new ApplicationException(
          ErrorCase.INVALID_STATE,
          `La pelota ${ballId} no pertenece al partido ${matchId}`,
        );
      }
      validatedBallIds.add(ballId);
    }

    if (playerId != null && !validatedPlayerIds.has(playerId)) {
      const belongs = await this.repository.isPlayerInMatchTeams(
        matchId,
        playerId,
      );
      if (!belongs) {
        throw new ApplicationException(
          ErrorCase.INVALID_STATE,
          `El jugador ${playerId} no participa en el partido ${matchId}`,
        );
      }
      validatedPlayerIds.add(playerId);
    }
  }

  private async assertMatchInProgress(matchId: number): Promise<void> {
    const match = await this.matchesService.findOne(matchId);
    if (match.status !== MatchStatus.IN_PROGRESS) {
      throw new ApplicationException(
        ErrorCase.INVALID_STATE,
        `El partido ${match.id} no está en curso, no se pueden registrar posiciones`,
      );
    }
  }

  private async getOrFail(id: number): Promise<SpatialPosition> {
    const entity = await this.repository.findById(id);
    if (!entity) {
      throw new ApplicationException(
        ErrorCase.NOT_FOUND,
        `No existe la posición espacial con id ${id}`,
      );
    }
    return entity;
  }

  private async save(entity: SpatialPosition): Promise<SpatialPosition> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }

  private async saveMany(
    entities: SpatialPosition[],
  ): Promise<SpatialPosition[]> {
    try {
      return await this.repository.saveMany(entities);
    } catch (error) {
      throw toApplicationException(error, MESSAGES);
    }
  }
}
