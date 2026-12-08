import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import {
  DuplicateRecordError,
  MissingReferenceError,
  RecordInUseError,
} from '../../common/persistence/database-errors';
import {
  SpatialPosition,
  SpatialTargetType,
} from '../entities/spatial-position.entity';
import { SpatialPositionMapper } from '../mappers/spatial-position.mapper';
import type { SpatialPositionRepository } from '../repositories/spatial-position.repository';
import { BallsService } from '../../balls/services/balls.service';
import { MatchStatus } from '../../matches/entities/match.entity';
import { MatchesService } from '../../matches/matches.service';
import type { SpatialTrackingGateway } from '../gateways/spatial-tracking.gateway';
import { SpatialPositionsService } from './spatial-positions.service';

const dto = {
  matchId: 3,
  ballId: 1,
  x: 10.5,
  y: 10.5,
  recordedAt: '2027-01-01T10:00:00.000Z',
};

describe('SpatialPositionsService', () => {
  let repository: jest.Mocked<SpatialPositionRepository>;
  let service: SpatialPositionsService;
  let ballsService: { findOne: jest.Mock };
  let matchesService: { findOne: jest.Mock };
  let gateway: {
    emitPositionUpdated: jest.Mock;
    emitPositionsUpdated: jest.Mock;
  };

  beforeEach(() => {
    repository = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
      findByMatchId: jest.fn().mockResolvedValue([]),
      findLatestByMatchId: jest.fn().mockResolvedValue([]),
      findMatchBoardContext: jest.fn(),
      isPlayerInMatchTeams: jest.fn().mockResolvedValue(true),
      save: jest.fn(async (entity: SpatialPosition) =>
        Object.assign(entity, { id: entity.id ?? 1 }),
      ),
      saveMany: jest.fn(async (entities: SpatialPosition[]) =>
        entities.map((entity, idx) => Object.assign(entity, { id: idx + 1 })),
      ),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    ballsService = { findOne: jest.fn().mockResolvedValue({ id: 1, matchId: 3 }) };
    matchesService = {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 3, status: MatchStatus.IN_PROGRESS }),
    };
    gateway = {
      emitPositionUpdated: jest.fn(),
      emitPositionsUpdated: jest.fn(),
    };
    service = new SpatialPositionsService(
      repository,
      new SpatialPositionMapper(),
      ballsService as unknown as BallsService,
      matchesService as unknown as MatchesService,
      gateway as unknown as SpatialTrackingGateway,
    );
  });

  const existing = () =>
    Object.assign(new SpatialPositionMapper().toEntity(dto, 3), { id: 4 });

  it('creates a ball position and emits via WebSocket', async () => {
    const result = await service.create(dto);
    expect(result).toMatchObject({
      id: 1,
      matchId: 3,
      targetType: SpatialTargetType.BALL,
      ballId: 1,
      playerId: null,
    });
    expect(repository.save).toHaveBeenCalled();
    expect(gateway.emitPositionUpdated).toHaveBeenCalledWith(result);
  });

  it('creates a player position independently of the ball', async () => {
    const result = await service.create({
      matchId: 3,
      playerId: 7,
      x: 45.2,
      y: 62.8,
    });

    expect(result).toMatchObject({
      id: 1,
      matchId: 3,
      targetType: SpatialTargetType.PLAYER,
      playerId: 7,
      ballId: null,
    });
    expect(repository.isPlayerInMatchTeams).toHaveBeenCalledWith(3, 7);
    expect(gateway.emitPositionUpdated).toHaveBeenCalledWith(result);
  });

  it('rejects a position without playerId or ballId', async () => {
    await expect(
      service.create({ matchId: 3, x: 10, y: 20 }),
    ).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_OPERATION,
    });
  });

  it('rejects a ball that belongs to a different match', async () => {
    ballsService.findOne.mockResolvedValue({ id: 1, matchId: 99 });

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('rejects a player that does not belong to match teams', async () => {
    repository.isPlayerInMatchTeams.mockResolvedValue(false);

    await expect(
      service.create({ matchId: 3, playerId: 99, x: 10, y: 20 }),
    ).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('rejects positions when match is not IN_PROGRESS', async () => {
    matchesService.findOne.mockResolvedValue({
      id: 3,
      status: MatchStatus.SCHEDULED,
    });

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('records a batch of positions and emits via WebSocket', async () => {
    const result = await service.recordForMatch(3, {
      positions: [
        { playerId: 7, x: 20, y: 30 },
        { ballId: 1, x: 50, y: 50 },
      ],
    });

    expect(Array.isArray(result)).toBe(true);
    expect(repository.saveMany).toHaveBeenCalledTimes(1);
    expect(gateway.emitPositionsUpdated).toHaveBeenCalledWith(3, result);
  });

  it('builds the match board merging latest player and ball positions', async () => {
    repository.findMatchBoardContext.mockResolvedValue({
      match: {
        id: 3,
        status: MatchStatus.IN_PROGRESS,
        scheduledAt: '2027-01-01T10:00:00.000Z',
        homeScore: 0,
        awayScore: 0,
        homeTeam: { id: 1, name: 'Home', city: 'Cali', logo: null },
        awayTeam: { id: 2, name: 'Away', city: 'Bogota', logo: null },
        sport: { id: 1, name: 'Futbol' },
        venue: { id: 5, name: 'Estadio', city: 'Cali' },
      },
      homeTeamId: 1,
      awayTeamId: 2,
      ball: { id: 1, serialNumber: 'BALL-001', matchId: 3 },
      players: [
        {
          id: 7,
          userId: 10,
          document: '123',
          position: 'Delantero',
          jerseyNumber: 9,
          teamId: 1,
          teamSide: 'HOME',
        },
      ],
    });
    repository.findLatestByMatchId.mockResolvedValue([
      Object.assign(
        new SpatialPositionMapper().toEntity({ matchId: 3, playerId: 7, x: 33, y: 44 }, 3),
        { id: 10 },
      ),
      Object.assign(
        new SpatialPositionMapper().toEntity({ matchId: 3, ballId: 1, x: 51, y: 52 }, 3),
        { id: 11 },
      ),
    ]);

    const board = await service.getMatchBoard(3);
    expect(board.ball).toMatchObject({ id: 1, x: 51, y: 52 });
    expect(board.players[0]).toMatchObject({ id: 7, x: 33, y: 44 });
  });

  it('answers 409 when a unique value is repeated', async () => {
    repository.save.mockRejectedValue(new DuplicateRecordError());

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.ALREADY_EXISTS,
    });
  });

  it('answers 404 naming the missing reference', async () => {
    repository.save.mockRejectedValue(
      new MissingReferenceError('FK_spatial_positions_ball'),
    );

    await expect(service.create(dto)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe la pelota',
    });
  });

  it('lists the records', async () => {
    repository.findAll.mockResolvedValue([existing()]);

    await expect(service.findAll()).resolves.toHaveLength(1);
  });

  it('answers 404 for an unknown id', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.findOne(9)).rejects.toBeInstanceOf(
      ApplicationException,
    );
    await expect(service.findOne(9)).rejects.toMatchObject({
      errorCase: ErrorCase.NOT_FOUND,
      message: 'No existe la posición espacial con id 9',
    });
  });

  it('updates a record', async () => {
    repository.findById.mockResolvedValue(existing());

    await expect(service.update(4, dto)).resolves.toMatchObject({ id: 4 });
  });

  it('removes a record', async () => {
    repository.findById.mockResolvedValue(existing());

    await expect(service.remove(4)).resolves.toBeUndefined();
    expect(repository.remove).toHaveBeenCalled();
  });

  it('answers 409 when the record is still referenced', async () => {
    repository.findById.mockResolvedValue(existing());
    repository.remove.mockRejectedValue(new RecordInUseError());

    await expect(service.remove(4)).rejects.toMatchObject({
      errorCase: ErrorCase.INVALID_STATE,
    });
  });

  it('rethrows unexpected errors', async () => {
    repository.findById.mockRejectedValue(new Error('db down'));

    await expect(service.findOne(1)).rejects.toThrow('db down');
  });
});
