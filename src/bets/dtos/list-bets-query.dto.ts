import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsPositive } from 'class-validator';
import { BetStatus } from '../entities/bet-status.enum';

export class ListBetsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro partido debe ser un número entero' })
  @IsPositive({ message: 'El filtro partido debe ser un id positivo' })
  matchId?: number;

  @IsOptional()
  @IsEnum(BetStatus, {
    message: 'El estado debe ser PENDING, WON, LOST, VOID o CANCELLED',
  })
  status?: BetStatus;
}

export class ListMyBetsQueryDto {
  @IsOptional()
  @IsEnum(BetStatus, {
    message: 'El estado debe ser PENDING, WON, LOST, VOID o CANCELLED',
  })
  status?: BetStatus;
}
