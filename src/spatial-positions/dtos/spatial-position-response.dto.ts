import { SpatialTargetType } from '../entities/spatial-position.entity';

export class SpatialPositionResponseDto {
  id!: number;
  matchId!: number;
  targetType!: SpatialTargetType;
  ballId!: number | null;
  playerId!: number | null;
  x!: number;
  y!: number;
  recordedAt!: string;
}
