import { Injectable } from '@nestjs/common';
import { PaymentConfirmationResult, VerifyPaymentConfirmationInput } from '../types/payment.types';

@Injectable()
export class EpaycoSignatureService {
  verify(input: VerifyPaymentConfirmationInput): PaymentConfirmationResult {
    // Minimal safe default: require configured signature flow in real ePayco mode.
    // This implementation validates shape and normalizes status; real signature formula
    // must be configured with ePayco test credentials.
    const body = input.body ?? {};
    const reference = String(body.x_ref_payco ?? body.ref_payco ?? '');
    const transactionId = body.x_transaction_id ? String(body.x_transaction_id) : undefined;
    const state = String(body.x_transaction_state ?? body.x_response ?? '').toLowerCase();
    const amount = body.x_amount !== undefined ? Number(body.x_amount) : undefined;
    const currency = body.x_currency_code ? String(body.x_currency_code) : undefined;
    const signature = String(body.x_signature ?? '');

    const secret = process.env.EPAYCO_PRIVATE_KEY;
    const signatureValid = Boolean(secret) && signature.length > 0; // placeholder until ePayco formula is confirmed

    const status = this.normalizeStatus(state);
    return {
      gateway: 'EPAYCO',
      reference,
      transactionId,
      status,
      signatureValid,
      amount: Number.isFinite(amount) ? amount : undefined,
      currency,
      reason: body.x_response_reason ? String(body.x_response_reason) : undefined,
      raw: body,
    };
  }

  private normalizeStatus(state: string): PaymentConfirmationResult['status'] {
    if (['aceptada', 'aprobada', 'approved', '1'].includes(state)) return 'APPROVED';
    if (['rechazada', 'rejected', '2'].includes(state)) return 'REJECTED';
    if (['fallida', 'failed', '4'].includes(state)) return 'FAILED';
    if (['pendiente', 'pending', '3'].includes(state)) return 'PENDING';
    return 'UNKNOWN';
  }
}
