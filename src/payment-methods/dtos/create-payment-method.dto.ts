import { IsEnum } from 'class-validator';
import { PaymentMethodType } from '../entities/payment-method-type.enum';

export class CreatePaymentMethodDto {
  @IsEnum(PaymentMethodType, {
    message: 'El campo tipo debe ser CARD o PSE',
  })
  type!: PaymentMethodType;
}
