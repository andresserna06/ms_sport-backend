import { ApplicationException } from '../../exception/application.exception';
import { ErrorCase } from '../../exception/error-case.enum';
import { PaymentMethodType } from '../../payment-methods/entities/payment-method-type.enum';

export type PaymentMethodReferenceValidator = (reference: string) => void;

const validateCardReference: PaymentMethodReferenceValidator = (
  reference: string,
): void => {
  if (!/^\d{4}$/.test(reference)) {
    throw new ApplicationException(
      ErrorCase.INVALID_OPERATION,
      'Para tarjeta, la referencia debe tener exactamente los últimos 4 dígitos',
    );
  }
};

const validatePseReference: PaymentMethodReferenceValidator = (
  reference: string,
): void => {
  if (!reference.trim()) {
    throw new ApplicationException(
      ErrorCase.INVALID_OPERATION,
      'Para PSE, la referencia debe indicar el nombre del banco',
    );
  }
};

export const PAYMENT_METHOD_REFERENCE_VALIDATORS: Record<
  PaymentMethodType,
  PaymentMethodReferenceValidator
> = {
  [PaymentMethodType.CARD]: validateCardReference,
  [PaymentMethodType.PSE]: validatePseReference,
};

export function validatePaymentMethodReference(
  type: PaymentMethodType,
  reference: string,
): void {
  const validator = PAYMENT_METHOD_REFERENCE_VALIDATORS[type];
  if (!validator) {
    throw new ApplicationException(
      ErrorCase.INVALID_OPERATION,
      'El tipo de método de pago no está soportado para registro de aficionado',
    );
  }
  validator(reference);
}
