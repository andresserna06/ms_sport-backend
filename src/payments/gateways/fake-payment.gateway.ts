import { Injectable } from '@nestjs/common';
import { PaymentGateway } from '../ports/payment-gateway.port';
import {
  InitiatePaymentInput,
  InitiatePaymentResult,
  PaymentConfirmationResult,
  VerifyPaymentConfirmationInput,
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

  async verifyConfirmation(
    input: VerifyPaymentConfirmationInput,
  ): Promise<PaymentConfirmationResult> {
    const body = input.body ?? {};
    const reference = String(body.x_ref_payco ?? body.reference ?? '');
    const state = String(body.x_transaction_state ?? body.status ?? '').toLowerCase();
    const status = ['approved', 'aceptada', '1'].includes(state)
      ? 'APPROVED'
      : ['rejected', 'rechazada', '2'].includes(state)
        ? 'REJECTED'
        : ['failed', 'fallida', '4'].includes(state)
          ? 'FAILED'
          : ['pending', 'pendiente', '3'].includes(state)
            ? 'PENDING'
            : 'UNKNOWN';
    const expectedSignature = process.env.FAKE_PAYMENT_SECRET ?? 'fake-signature';
    const signature = String(body.x_signature ?? body.signature ?? '');
    return {
      gateway: 'FAKE',
      reference,
      transactionId: body.x_transaction_id ? String(body.x_transaction_id) : undefined,
      status,
      signatureValid: signature === expectedSignature,
      amount: body.x_amount !== undefined ? Number(body.x_amount) : undefined,
      currency: body.x_currency_code ? String(body.x_currency_code) : undefined,
      reason: body.x_response_reason ? String(body.x_response_reason) : undefined,
      raw: body,
    };
  }
}
