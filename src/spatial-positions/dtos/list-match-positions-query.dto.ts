import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsPositive } from 'class-validator';
import { toBoolean } from '../../common/transformers/query-transformers';

export class ListMatchPositionsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro playerId debe ser un número entero' })
  @IsPositive({ message: 'El filtro playerId debe ser un id positivo' })
  playerId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro ballId debe ser un número entero' })
  @IsPositive({ message: 'El filtro ballId debe ser un id positivo' })
  ballId?: number;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'El filtro latest debe ser true o false' })
  latest?: boolean;
}
