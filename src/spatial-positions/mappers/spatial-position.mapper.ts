import { Injectable } from '@nestjs/common';
import { CreateSpatialPositionDto } from '../dtos/create-spatial-position.dto';
import { SpatialPositionResponseDto } from '../dtos/spatial-position-response.dto';
import { UpdateSpatialPositionDto } from '../dtos/update-spatial-position.dto';
import {
  SpatialPosition,
  SpatialTargetType,
} from '../entities/spatial-position.entity';

@Injectable()
export class SpatialPositionMapper {
  toEntity(
    dto: CreateSpatialPositionDto,
    resolvedMatchId?: number,
  ): SpatialPosition {
    const entity = new SpatialPosition();
    const targetType =
      dto.playerId != null ? SpatialTargetType.PLAYER : SpatialTargetType.BALL;

    entity.matchId = resolvedMatchId ?? dto.matchId ?? 0;
    entity.targetType = targetType;
    entity.ballId = dto.ballId ?? null;
    entity.playerId = dto.playerId ?? null;
    entity.x = dto.x;
    entity.y = dto.y;
    entity.recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : new Date();
    return entity;
  }

  // PUT replaces every editable field.
  replaceEntity(
    entity: SpatialPosition,
    dto: UpdateSpatialPositionDto,
    resolvedMatchId?: number,
  ): SpatialPosition {
    entity.matchId = resolvedMatchId ?? dto.matchId ?? entity.matchId;
    entity.targetType =
      dto.playerId != null ? SpatialTargetType.PLAYER : SpatialTargetType.BALL;
    entity.ballId = dto.ballId ?? null;
    entity.playerId = dto.playerId ?? null;
    entity.x = dto.x;
    entity.y = dto.y;
    entity.recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : new Date();
    return entity;
  }

  toResponseDto(entity: SpatialPosition): SpatialPositionResponseDto {
    return {
      id: entity.id,
      matchId: entity.matchId,
      targetType: entity.targetType,
      ballId: entity.ballId ?? null,
      playerId: entity.playerId ?? null,
      x: entity.x,
      y: entity.y,
      recordedAt: entity.recordedAt.toISOString(),
    };
  }

  toResponseDtoList(entities: SpatialPosition[]): SpatialPositionResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
