import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { PaymentConfirmationResult } from '../types/payment.types';

@Injectable()
export class EpaycoSignatureService {
  private readonly logger = new Logger(EpaycoSignatureService.name);

  constructor(private readonly configService: ConfigService) {}

  verify(payload: Record<string, unknown>): PaymentConfirmationResult {
    const custId = this.configService.get<string>('EPAYCO_P_CUST_ID') ?? '';
    const pKey = this.configService.get<string>('EPAYCO_P_KEY') ?? '';
    const reference = String(payload['x_id_invoice'] ?? payload['x_extra1'] ?? '').trim();
    const transactionId = payload['x_transaction_id'] ? String(payload['x_transaction_id']) : undefined;
    const epaycoRef = payload['x_ref_payco'] ? String(payload['x_ref_payco']) : undefined;
    const amount = this.toNumber(payload['x_amount']);
    const currency = payload['x_currency_code'] ? String(payload['x_currency_code']) : undefined;
    const signature = String(payload['x_signature'] ?? '').toLowerCase();
    const expected = createHash('sha256')
      .update(`${custId}^${pKey}^${payload['x_ref_payco'] ?? ''}^${payload['x_transaction_id'] ?? ''}^${payload['x_amount'] ?? ''}^${payload['x_currency_code'] ?? ''}`)
      .digest('hex')
      .toLowerCase();

    const status = this.mapStatus(String(payload['x_cod_response'] ?? payload['x_response'] ?? '').trim());
    const signatureValid = Boolean(signature) && signature === expected;

    if (!signatureValid) {
      this.logger.warn(
        `Invalid ePayco signature reference=${reference || 'n/a'} refPayco=${epaycoRef ?? 'n/a'} tx=${transactionId ?? 'n/a'} hasSignature=${Boolean(signature)}`,
      );
    }

    return {
      gateway: 'EPAYCO',
      reference,
      invoice: payload['x_id_invoice'] ? String(payload['x_id_invoice']) : undefined,
      epaycoRef,
      transactionId,
      status,
      amount,
      currency,
      signatureValid,
      raw: payload,
    };
  }

  private mapStatus(code: string): PaymentConfirmationResult['status'] {
    switch (code) {
      case '1':
        return 'APPROVED';
      case '2':
      case '4':
        return 'REJECTED';
      case '3':
        return 'PENDING';
      default:
        return 'FAILED';
    }
  }

  private toNumber(value: unknown): number | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
