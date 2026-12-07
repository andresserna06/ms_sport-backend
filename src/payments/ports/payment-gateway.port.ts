import {
  InitiatePaymentInput,
  InitiatePaymentResult,
} from '../types/payment.types';

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export interface PaymentGateway {
  initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
}
