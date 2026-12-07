import { IsBoolean, IsDateString, IsInt, IsOptional, Min, ValidateIf } from 'class-validator';

export class UpdateMatchDto {
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  phaseId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  homeTeamId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  awayTeamId?: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  venueId?: number | null;

  @IsOptional()
  @IsBoolean({ message: 'El campo venta de entradas habilitada debe ser true o false' })
  ticketSalesEnabled?: boolean;
}
