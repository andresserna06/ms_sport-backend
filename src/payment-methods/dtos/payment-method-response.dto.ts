import { PaymentMethodType } from '../entities/payment-method-type.enum';

export class PaymentMethodResponseDto {
  id!: number;
  type!: PaymentMethodType;
}
