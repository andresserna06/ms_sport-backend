import { IsBoolean, IsDateString, IsInt, IsOptional, Min } from 'class-validator';

export class CreateMatchDto {
  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  homeTeamId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  awayTeamId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  venueId?: number;

  @IsOptional()
  @IsBoolean({ message: 'El campo venta de entradas habilitada debe ser true o false' })
  ticketSalesEnabled?: boolean;
}
