import { Injectable } from '@nestjs/common';
import { PaymentGateway } from '../ports/payment-gateway.port';
import {
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentConfirmationResult,
  VerifyPaymentConfirmationInput,
} from '../types/payment.types';
import { EpaycoSignatureService } from './epayco-signature.service';

@Injectable()
export class EpaycoPaymentGateway implements PaymentGateway {
  constructor(private readonly signatureService: EpaycoSignatureService) {}

  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const reference = `EPAYCO-TICKET-${input.ticketId}-${Date.now()}`;
    return {
      gateway: 'EPAYCO',
      reference,
      status: 'PENDING',
      checkoutUrl: process.env.EPAYCO_CHECKOUT_URL ?? undefined,
      raw: {
        mode: process.env.EPAYCO_TEST === 'true' ? 'test' : 'production',
        ticketId: input.ticketId,
      },
    };
  }

  async verifyConfirmation(
    input: VerifyPaymentConfirmationInput,
  ): Promise<PaymentConfirmationResult> {
    return this.signatureService.verify(input);
  }
}
