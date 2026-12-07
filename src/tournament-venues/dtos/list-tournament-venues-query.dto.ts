import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive } from 'class-validator';

export class ListTournamentVenuesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro torneo debe ser un número entero' })
  @IsPositive({ message: 'El filtro torneo debe ser un id positivo' })
  tournamentId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El filtro escenario debe ser un número entero' })
  @IsPositive({ message: 'El filtro escenario debe ser un id positivo' })
  venueId?: number;
}
