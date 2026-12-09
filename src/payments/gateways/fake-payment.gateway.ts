import { Injectable } from '@nestjs/common';
import { PaymentGateway } from '../ports/payment-gateway.port';
import {
  InitiatePaymentInput,
  InitiatePaymentResult,
} from '../types/payment.types';

@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const isBet = input.purpose === 'BET';
    const itemId = isBet ? input.betId : input.ticketId;
    const kind = isBet ? 'BET' : 'TICKET';
    return {
      gateway: 'FAKE',
      reference: `FAKE-${kind}-${itemId}-${Date.now()}`,
      status: 'PENDING',
      checkoutUrl: `https://fake-payments.local/checkout/${kind.toLowerCase()}/${itemId}`,
    };
  }
}
