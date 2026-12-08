import { IsEnum, IsInt, IsNumber, IsPositive } from 'class-validator';
import { BetSelection } from '../entities/bet-selection.enum';

// The fan comes from the token and the odds from the match odds: neither is
// accepted in the body (C8, C11).
export class PlaceBetDto {
  @IsInt({ message: 'El campo partido debe ser un número entero' })
  @IsPositive({ message: 'El campo partido debe ser un id positivo' })
  matchId!: number;

  @IsEnum(BetSelection, {
    message: 'La selección debe ser HOME_WIN, DRAW o AWAY_WIN',
  })
  selection!: BetSelection;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El valor apostado debe ser un número con máximo 2 decimales' },
  )
  @IsPositive({ message: 'El valor apostado debe ser mayor que cero' })
  amount!: number;

  @IsInt({ message: 'El método de pago debe ser un número entero' })
  @IsPositive({ message: 'El método de pago debe ser un id positivo' })
  fanPaymentMethodId!: number;
}
