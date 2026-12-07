import { createHash, timingSafeEqual } from 'crypto';
import { Injectable } from '@nestjs/common';
import { PaymentConfirmationResult, VerifyPaymentConfirmationInput } from '../types/payment.types';

@Injectable()
export class EpaycoSignatureService {
  verify(input: VerifyPaymentConfirmationInput): PaymentConfirmationResult {
    const body = input.body ?? {};
    const invoice = this.asString(body.x_id_invoice);
    const refPayco = this.asString(body.x_ref_payco ?? body.ref_payco);
    const transactionId = this.asString(body.x_transaction_id) || undefined;
    const amountRaw = this.asString(body.x_amount);
    const currency = this.asString(body.x_currency_code) || undefined;
    const signature = this.asString(body.x_signature).toLowerCase();
    const codResponse = this.asString(body.x_cod_response);
    const responseText = this.asString(body.x_response_reason_text ?? body.x_response_reason);
    const response = this.asString(body.x_response ?? body.x_transaction_state);

    const custId = process.env.EPAYCO_P_CUST_ID ?? '';
    const pKey = process.env.EPAYCO_P_KEY ?? '';
    const expected = this.buildSignature(custId, pKey, refPayco, transactionId ?? '', amountRaw, currency ?? '');
    const signatureValid = this.safeEqual(expected, signature);

    return {
      gateway: 'EPAYCO',
      reference: invoice || refPayco,
      invoice: invoice || undefined,
      epaycoRef: refPayco || undefined,
      transactionId,
      status: this.normalizeStatus(codResponse, response),
      signatureValid,
      amount: amountRaw !== '' && Number.isFinite(Number(amountRaw)) ? Number(amountRaw) : undefined,
      amountRaw: amountRaw || undefined,
      currency,
      reason: responseText || response || undefined,
      raw: body,
    };
  }

  buildSignature(custId: string, pKey: string, refPayco: string, transactionId: string, amount: string, currency: string): string {
    // Official ePayco formula: SHA256(p_cust_id_cliente^p_key^x_ref_payco^x_transaction_id^x_amount^x_currency_code)
    const payload = [custId, pKey, refPayco, transactionId, amount, currency].join('^');
    return createHash('sha256').update(payload).digest('hex');
  }

  private normalizeStatus(codResponse: string, response: string): PaymentConfirmationResult['status'] {
    const code = codResponse.trim();
    if (code === '1') return 'APPROVED';
    if (code === '2') return 'REJECTED';
    if (code === '3') return 'PENDING';
    if (code === '4') return 'FAILED';

    const state = response.trim().toLowerCase();
    if (['aceptada', 'aprobada', 'approved', '1'].includes(state)) return 'APPROVED';
    if (['rechazada', 'rejected', '2'].includes(state)) return 'REJECTED';
    if (['pendiente', 'pending', '3'].includes(state)) return 'PENDING';
    if (['fallida', 'failed', '4'].includes(state)) return 'FAILED';
    return 'UNKNOWN';
  }

  private safeEqual(expected: string, received: string): boolean {
    if (!expected || !received) return false;
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(received, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  private asString(value: unknown): string {
    if (value === undefined || value === null) return '';
    return String(value).trim();
  }
}
