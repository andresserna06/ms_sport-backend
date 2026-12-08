import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive } from 'class-validator';

export class ListFanTeamsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro aficionado debe ser un número entero' })
  @IsPositive({ message: 'El filtro aficionado debe ser un id positivo' })
  fanId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro equipo debe ser un número entero' })
  @IsPositive({ message: 'El filtro equipo debe ser un id positivo' })
  teamId?: number;
}
