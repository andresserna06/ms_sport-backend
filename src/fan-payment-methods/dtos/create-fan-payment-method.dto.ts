import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { trimString } from '../../common/transformers/query-transformers';

export class CreateFanPaymentMethodDto {
  @IsInt({ message: 'El campo aficionado debe ser un número entero' })
  @IsPositive({ message: 'El campo aficionado debe ser un id positivo' })
  fanId!: number;

  @IsInt({ message: 'El campo método de pago debe ser un número entero' })
  @IsPositive({ message: 'El campo método de pago debe ser un id positivo' })
  paymentMethodId!: number;

  @Transform(trimString)
  @IsString({ message: 'El campo alias debe ser un texto' })
  @IsNotEmpty({ message: 'El campo alias es obligatorio' })
  @MaxLength(100, {
    message: 'El campo alias no puede superar los 100 caracteres',
  })
  alias!: string;

  @Transform(trimString)
  @IsString({ message: 'El campo referencia debe ser un texto' })
  @IsNotEmpty({ message: 'El campo referencia es obligatorio' })
  @MaxLength(120, {
    message: 'El campo referencia no puede superar los 120 caracteres',
  })
  reference!: string;

  @IsOptional()
  @IsBoolean({ message: 'El campo estado activo debe ser true o false' })
  active?: boolean;
}
