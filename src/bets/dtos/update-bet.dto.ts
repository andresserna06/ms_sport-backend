import { IsInt, IsNumber, IsOptional, IsPositive } from 'class-validator';

// Only the amount and the payment method can change before the match starts;
// the match, the selection and the odds never change (P7, C11).
export class UpdateBetDto {
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'El valor apostado debe ser un número con máximo 2 decimales' },
  )
  @IsPositive({ message: 'El valor apostado debe ser mayor que cero' })
  amount?: number;

  @IsOptional()
  @IsInt({ message: 'El método de pago debe ser un número entero' })
  @IsPositive({ message: 'El método de pago debe ser un id positivo' })
  fanPaymentMethodId?: number;
}
