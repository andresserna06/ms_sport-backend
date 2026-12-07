import { IsInt, IsPositive } from 'class-validator';

export class CreateTicketDto {
  @IsInt({ message: 'El campo aficionado debe ser un número entero' })
  @IsPositive({ message: 'El campo aficionado debe ser un id positivo' })
  fanId!: number;

  @IsInt({ message: 'El campo partido debe ser un número entero' })
  @IsPositive({ message: 'El campo partido debe ser un id positivo' })
  matchId!: number;

  @IsInt({ message: 'El campo localidad debe ser un número entero' })
  @IsPositive({ message: 'El campo localidad debe ser un id positivo' })
  seatingZoneId!: number;

  @IsInt({ message: 'El campo método de pago del aficionado debe ser un número entero' })
  @IsPositive({ message: 'El campo método de pago del aficionado debe ser un id positivo' })
  fanPaymentMethodId!: number;
}
