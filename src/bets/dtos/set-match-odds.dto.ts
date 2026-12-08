import { IsNumber, IsOptional, Max, Min, ValidateIf } from 'class-validator';

const ODDS_MESSAGE = 'debe ser un número con máximo 2 decimales';

// Odds are decimal (European): a winning bet pays amount x odds, so they must
// be greater than 1. drawOdds can be null when a draw cannot be bet on.
export class SetMatchOddsDto {
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: `La cuota local ${ODDS_MESSAGE}` },
  )
  @Min(1.01, { message: 'La cuota local debe ser mayor que 1' })
  @Max(9999.99, { message: 'La cuota local no puede superar 9999.99' })
  homeWinOdds!: number;

  @IsOptional()
  @ValidateIf((_dto, value) => value !== null)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: `La cuota de empate ${ODDS_MESSAGE}` },
  )
  @Min(1.01, { message: 'La cuota de empate debe ser mayor que 1' })
  @Max(9999.99, { message: 'La cuota de empate no puede superar 9999.99' })
  drawOdds?: number | null;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: `La cuota visitante ${ODDS_MESSAGE}` },
  )
  @Min(1.01, { message: 'La cuota visitante debe ser mayor que 1' })
  @Max(9999.99, { message: 'La cuota visitante no puede superar 9999.99' })
  awayWinOdds!: number;
}
