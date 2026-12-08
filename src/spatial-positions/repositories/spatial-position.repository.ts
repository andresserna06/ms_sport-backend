import { SpatialPosition } from '../entities/spatial-position.entity';
import {
  BoardBallDto,
  BoardMatchDto,
  BoardPlayerDto,
} from '../dtos/match-board-response.dto';

export const SPATIAL_POSITIONS_REPOSITORY = Symbol(
  'SPATIAL_POSITIONS_REPOSITORY',
);

export interface MatchPositionFilter {
  playerId?: number;
  ballId?: number;
}

export interface MatchBoardContext {
  match: BoardMatchDto;
  homeTeamId: number | null;
  awayTeamId: number | null;
  ball: Omit<BoardBallDto, 'x' | 'y' | 'recordedAt'> | null;
  players: Array<Omit<BoardPlayerDto, 'x' | 'y' | 'recordedAt'>>;
}

export interface SpatialPositionRepository {
  findAll(): Promise<SpatialPosition[]>;
  findById(id: number): Promise<SpatialPosition | null>;
  findByMatchId(
    matchId: number,
    filter?: MatchPositionFilter,
  ): Promise<SpatialPosition[]>;
  findLatestByMatchId(matchId: number): Promise<SpatialPosition[]>;
  findMatchBoardContext(matchId: number): Promise<MatchBoardContext | null>;
  isPlayerInMatchTeams(matchId: number, playerId: number): Promise<boolean>;
  // Throws DuplicateRecordError or MissingReferenceError (see common/persistence).
  save(entity: SpatialPosition): Promise<SpatialPosition>;
  saveMany(entities: SpatialPosition[]): Promise<SpatialPosition[]>;
  // Throws RecordInUseError when another record still references it.
  remove(entity: SpatialPosition): Promise<void>;
}
