import { Injectable } from '@nestjs/common';
import { PaymentGateway } from '../ports/payment-gateway.port';
import {
  InitiatePaymentInput,
  InitiatePaymentResult,
} from '../types/payment.types';

@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    return {
      gateway: 'FAKE',
      reference: `FAKE-TICKET-${input.ticketId}-${Date.now()}`,
      status: 'PENDING',
      checkoutUrl: `https://fake-payments.local/checkout/${input.ticketId}`,
    };
  }
}
